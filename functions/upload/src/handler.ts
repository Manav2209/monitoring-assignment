import { createHash } from "node:crypto";
import { cleanCsv } from "./clean";
import { CsvValidationError } from "./types";
import {
  type ApiDataset,
  consumeUploadRateLimit,
  findDatasetByHash,
  insertDataset,
  type RateLimitDecision,
} from "./store";

const MAX_BYTES = 5 * 1024 * 1024;
// Keep uploads inside the Neon HTTP transaction budget: the provided 30-day
// file is ~15.6k raw rows, so 20k leaves headroom. Bigger files belong in an
// async ingestion path (see the README's future-work notes).
const MAX_ROWS = 20_000;
const SLOT_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX = parsePositiveInt(process.env.RATE_LIMIT_MAX, 10);
const GLOBAL_RATE_LIMIT_MAX = parsePositiveInt(
  process.env.GLOBAL_RATE_LIMIT_MAX,
  100,
);
const RATE_LIMIT_WINDOW_SECONDS = parsePositiveInt(
  process.env.RATE_LIMIT_WINDOW_SECONDS,
  900,
);

export interface FunctionUrlEvent {
  version?: string;
  rawPath?: string;
  headers?: Record<string, string | undefined>;
  body?: string | null;
  isBase64Encoded?: boolean;
  requestContext?: {
    http?: { method?: string; path?: string; sourceIp?: string };
  };
}

interface FunctionUrlContext {
  awsRequestId?: string;
}

interface HttpResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };

/**
 * Entry point for the AWS Lambda Function URL (payload format 2.0).
 * Stateless: every request carries the CSV, and all state lives in Postgres.
 */
export async function handler(
  event: FunctionUrlEvent,
  context: FunctionUrlContext = {},
): Promise<HttpResponse> {
  const method = (event.requestContext?.http?.method ?? "GET").toUpperCase();

  if (method === "OPTIONS") {
    return { statusCode: 204, headers: corsHeaders(event), body: "" };
  }

  if (method === "GET") {
    return json(event, 200, { ok: true, service: "sla-upload" });
  }

  if (method !== "POST") {
    return error(event, 405, "METHOD_NOT_ALLOWED", "Use POST with a raw CSV body.");
  }

  const contentType = (header(event, "content-type") ?? "").toLowerCase();
  if (contentType.startsWith("multipart/form-data")) {
    return error(
      event,
      415,
      "UNSUPPORTED_CONTENT_TYPE",
      "Send the CSV as the raw request body (Content-Type: text/csv), not multipart form data.",
    );
  }

  const body = decodeBody(event);
  if (body.trim() === "") {
    return error(event, 400, "EMPTY_BODY", "The request body is empty.");
  }

  const size = Buffer.byteLength(body, "utf8");
  if (size > MAX_BYTES) {
    return error(
      event,
      413,
      "FILE_TOO_LARGE",
      `The CSV is ${(size / 1024 / 1024).toFixed(1)} MB; the limit is 5 MB.`,
    );
  }

  const rowCount = body.split("\n").length - 1;
  if (rowCount > MAX_ROWS + 1) {
    return error(
      event,
      413,
      "TOO_MANY_ROWS",
      `The CSV has more than ${MAX_ROWS.toLocaleString("en-US")} rows.`,
    );
  }

  let rateLimit: RateLimitDecision | null = null;
  try {
    rateLimit = await consumeUploadRateLimit(
      event.requestContext?.http?.sourceIp ?? "unknown",
      {
        perIp: RATE_LIMIT_MAX,
        global: GLOBAL_RATE_LIMIT_MAX,
        windowSeconds: RATE_LIMIT_WINDOW_SECONDS,
      },
    );
  } catch (caught) {
    // Fail open: a rate-limit store outage should not block legitimate uploads.
    console.error("rate limit unavailable", context.awsRequestId, caught);
  }

  if (rateLimit !== null && !rateLimit.allowed) {
    return error(
      event,
      429,
      "RATE_LIMITED",
      `Too many uploads. Try again in ${rateLimit.retryAfterSeconds} seconds.`,
      undefined,
      {
        "Retry-After": String(rateLimit.retryAfterSeconds),
        "X-RateLimit-Limit": String(rateLimit.limit),
        "X-RateLimit-Remaining": "0",
      },
    );
  }

  const rateHeaders: Record<string, string> =
    rateLimit === null
      ? {}
      : {
          "X-RateLimit-Limit": String(rateLimit.limit),
          "X-RateLimit-Remaining": String(rateLimit.remaining),
        };

  let cleaned;
  try {
    cleaned = cleanCsv(body);
  } catch (caught) {
    if (caught instanceof CsvValidationError) {
      return error(event, 400, caught.code, caught.message);
    }
    throw caught;
  }

  if (cleaned.stats.cleanRows === 0) {
    return error(
      event,
      400,
      "NO_VALID_ROWS",
      "No usable check rows were found in the file.",
    );
  }

  const filename = safeFilename(header(event, "x-filename"));
  const sha256 = createHash("sha256").update(body).digest("hex");

  try {
    const existing = await findDatasetByHash(sha256);
    if (existing !== null) {
      console.log("upload reused", context.awsRequestId, existing.id);
      return json(
        event,
        200,
        {
          reused: true,
          coverage: coverageOf(existing),
          dataset: existing,
        },
        rateHeaders,
      );
    }

    const dataset = await insertDataset(filename, sha256, cleaned);
    console.log(
      "upload stored",
      context.awsRequestId,
      dataset.id,
      `${dataset.cleanRows} rows`,
    );
    return json(
      event,
      201,
      {
        reused: false,
        coverage: coverageOf(dataset),
        dataset,
      },
      rateHeaders,
    );
  } catch (caught) {
    if (isUniqueViolation(caught)) {
      // Two identical uploads can race between the hash lookup and the insert.
      // The loser gets a unique violation; wait briefly and return the winner.
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const existing = await findDatasetByHash(sha256);
        if (existing !== null) {
          console.log("upload reused after race", context.awsRequestId, existing.id);
          return json(
            event,
            200,
            {
              reused: true,
              coverage: coverageOf(existing),
              dataset: existing,
            },
            rateHeaders,
          );
        }
        await sleep(150);
      }
    }

    console.error("upload failed", context.awsRequestId, caught);
    return error(
      event,
      500,
      "PROCESSING_FAILED",
      "The upload could not be stored. Please retry.",
      context.awsRequestId,
    );
  }
}

function decodeBody(event: FunctionUrlEvent): string {
  const body = event.body ?? "";
  if (!event.isBase64Encoded) return body;
  return Buffer.from(body, "base64").toString("utf8");
}

function header(event: FunctionUrlEvent, name: string): string | undefined {
  const headers = event.headers ?? {};
  const key = Object.keys(headers).find(
    (candidate) => candidate.toLowerCase() === name.toLowerCase(),
  );
  return key === undefined ? undefined : headers[key];
}

function safeFilename(raw: string | undefined): string {
  if (raw === undefined || raw.trim() === "") return "upload.csv";
  const base = raw.split(/[\\/]/).pop()?.trim() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 200);
  return cleaned === "" ? "upload.csv" : cleaned;
}

function coverageOf(dataset: ApiDataset): number {
  const start = new Date(dataset.rangeStart).getTime();
  const end = new Date(dataset.rangeEnd).getTime();
  const slots = Math.floor((end - start) / SLOT_MS) + 1;
  const expected = slots * dataset.services.length;
  if (!Number.isFinite(expected) || expected <= 0) return 0;
  return Number(((dataset.cleanRows / expected) * 100).toFixed(3));
}

function corsHeaders(event: FunctionUrlEvent): Record<string, string> {
  const configured = (process.env.ALLOWED_ORIGINS ?? "http://localhost:3000")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value !== "");
  const allowAll = configured.includes("*") || configured.length === 0;
  const origin = header(event, "origin");
  const allowOrigin = allowAll
    ? "*"
    : origin !== undefined && configured.includes(origin)
      ? origin
      : (configured[0] ?? "");

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Filename",
    "Access-Control-Max-Age": "86400",
    ...(allowAll ? {} : { Vary: "Origin" }),
  };
}

function json(
  event: FunctionUrlEvent,
  statusCode: number,
  payload: unknown,
  extraHeaders: Record<string, string> = {},
): HttpResponse {
  return {
    statusCode,
    headers: { ...JSON_HEADERS, ...corsHeaders(event), ...extraHeaders },
    body: JSON.stringify(payload),
  };
}

function error(
  event: FunctionUrlEvent,
  statusCode: number,
  code: string,
  message: string,
  requestId?: string,
  extraHeaders: Record<string, string> = {},
): HttpResponse {
  return json(
    event,
    statusCode,
    {
      error: {
        code,
        message,
        ...(requestId === undefined ? {} : { requestId }),
      },
    },
    extraHeaders,
  );
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function isUniqueViolation(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { code?: string }).code === "23505"
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

import { NextResponse, type NextRequest } from "next/server";
import { LOG_PAGE_SIZE, MAX_PAGE } from "@/lib/constants";
import { consumeRateLimit, saltedKey } from "@/lib/rateLimit";
import { getChecksPage } from "@/lib/queries";
import type { ResultFilter } from "@/lib/types";

export const dynamic = "force-dynamic";

const RESULT_FILTERS: ResultFilter[] = ["all", "success", "failure", "invalid"];

const READ_RATE_LIMIT_MAX = parsePositiveInt(
  process.env.READ_RATE_LIMIT_MAX,
  300,
);
const READ_RATE_LIMIT_WINDOW_SECONDS = parsePositiveInt(
  process.env.READ_RATE_LIMIT_WINDOW_SECONDS,
  900,
);

function parsePositiveInt(
  value: string | undefined,
  fallback: number,
): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Read-only endpoint used by the dashboard's client-side log pagination.
 * It keeps page changes from re-rendering the whole server page (and stats).
 * Rate limited per source IP through the shared Postgres fixed window.
 */
export async function GET(request: NextRequest) {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const ip = forwarded.split(",")[0]?.trim() || "unknown";

  let decision = null;
  try {
    decision = await consumeRateLimit(
      [{ key: saltedKey("read", ip), limit: READ_RATE_LIMIT_MAX }],
      READ_RATE_LIMIT_WINDOW_SECONDS,
    );
  } catch (caught) {
    // Fail open: the rate-limit store should not break the dashboard.
    console.error("read rate limit unavailable", caught);
  }

  const rateHeaders: Record<string, string> = decision
    ? {
        "X-RateLimit-Limit": String(decision.limit),
        "X-RateLimit-Remaining": String(decision.remaining),
      }
    : {};

  if (decision !== null && !decision.allowed) {
    return NextResponse.json(
      {
        error: {
          code: "RATE_LIMITED",
          message: `Too many requests. Try again in ${decision.retryAfterSeconds} seconds.`,
        },
      },
      {
        status: 429,
        headers: {
          ...rateHeaders,
          "Retry-After": String(decision.retryAfterSeconds),
          "X-RateLimit-Remaining": "0",
        },
      },
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const datasetId = searchParams.get("datasetId");
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  if (datasetId === null || from === null || to === null) {
    return NextResponse.json(
      { error: "datasetId, from and to are required" },
      { status: 400, headers: rateHeaders },
    );
  }

  const fromDate = new Date(from);
  const toDate = new Date(to);
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
    return NextResponse.json(
      { error: "Invalid date range" },
      { status: 400, headers: rateHeaders },
    );
  }

  const requestedResult = (searchParams.get("result") ?? "all") as ResultFilter;
  const result = RESULT_FILTERS.includes(requestedResult)
    ? requestedResult
    : "all";

  const requestedPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const page = Math.min(
    Math.max(1, Number.isFinite(requestedPage) ? requestedPage : 1),
    MAX_PAGE,
  );

  try {
    const data = await getChecksPage(
      {
        datasetId,
        from: fromDate,
        to: toDate,
        serviceId: searchParams.get("service") || null,
      },
      { result, agent: searchParams.get("agent") || null },
      page,
      LOG_PAGE_SIZE,
    );

    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store", ...rateHeaders },
    });
  } catch (caught) {
    console.error("GET /api/checks failed", caught);
    return NextResponse.json(
      { error: "Could not load checks" },
      { status: 500, headers: rateHeaders },
    );
  }
}

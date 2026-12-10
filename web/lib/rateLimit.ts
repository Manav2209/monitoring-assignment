import { createHmac } from "node:crypto";
import { getSql } from "./db";

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Salt for hashed rate-limit keys. `RATE_LIMIT_SALT` wins when set; the
 * database URL is a stable secret fallback so no manual setup is required.
 */
export function rateLimitSalt(): string {
  return process.env.RATE_LIMIT_SALT ?? process.env.DATABASE_URL ?? "sla-lens";
}

export function saltedKey(prefix: string, value: string): string {
  return `${prefix}:${createHmac("sha256", rateLimitSalt())
    .update(value)
    .digest("hex")
    .slice(0, 24)}`;
}

/**
 * Fixed-window rate limit shared through Postgres, so it holds across
 * stateless serverless invocations. Consumes every bucket in one atomic
 * upsert; a bucket counts as blocked when its count exceeds its limit.
 */
export async function consumeRateLimit(
  buckets: Array<{ key: string; limit: number }>,
  windowSeconds: number,
): Promise<RateLimitDecision> {
  const sql = getSql();
  const windowStart = new Date(
    Math.floor(Date.now() / 1000 / windowSeconds) * windowSeconds * 1000,
  );

  const params: unknown[] = [];
  const tuples: string[] = [];
  for (const bucket of buckets) {
    params.push(bucket.key, windowStart.toISOString(), 1);
    const base = params.length - 2;
    tuples.push(`($${base}, $${base + 1}, $${base + 2})`);
  }

  const rows = (await sql(
    `insert into rate_limits (bucket_key, window_start, count)
     values ${tuples.join(", ")}
     on conflict (bucket_key, window_start)
     do update set count = rate_limits.count + 1
     returning bucket_key, count`,
    params,
  )) as unknown as Array<{ bucket_key: string; count: number }>;

  let allowed = true;
  let remaining = Number.POSITIVE_INFINITY;
  for (const bucket of buckets) {
    const count = Number(
      rows.find((row) => row.bucket_key === bucket.key)?.count ?? 0,
    );
    if (count > bucket.limit) allowed = false;
    remaining = Math.min(remaining, Math.max(0, bucket.limit - count));
  }

  const retryAfterSeconds = Math.max(
    0,
    Math.ceil(
      windowStart.getTime() / 1000 + windowSeconds - Date.now() / 1000,
    ),
  );

  // Keep the table bounded without adding work to every request.
  if (Math.random() < 0.02) {
    await sql(`delete from rate_limits where window_start < now() - interval '1 day'`);
  }

  return {
    allowed,
    limit: buckets[0]?.limit ?? 0,
    remaining: remaining === Number.POSITIVE_INFINITY ? 0 : remaining,
    retryAfterSeconds,
  };
}

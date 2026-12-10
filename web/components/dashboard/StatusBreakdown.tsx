import { formatNumber, formatPercent } from "@/lib/format";
import type { StatusCount } from "@/lib/types";

function color(code: number): string {
  if (code === 999) return "#94a3b8";
  if (code === 500) return "#dc2626";
  if (code === 502) return "#ef4444";
  if (code === 503) return "#f87171";
  if (code >= 500) return "#b91c1c";
  if (code >= 400) return "#d97706";
  if (code >= 300) return "#0284c7";
  return "#059669";
}

function describe(code: number): string {
  if (code === 999) return "Invalid reading";
  if (code === 500) return "Internal error";
  if (code === 502) return "Bad gateway";
  if (code === 503) return "Unavailable";
  if (code >= 500) return "Server error";
  if (code >= 400) return "Client error";
  if (code >= 300) return "Redirect";
  return "OK";
}

export function StatusBreakdown({
  statuses,
  total,
}: {
  statuses: StatusCount[];
  total: number;
}) {
  const sorted = [...statuses].sort((left, right) => {
    if (left.statusCode === 999) return 1;
    if (right.statusCode === 999) return -1;
    return left.statusCode - right.statusCode;
  });

  let cursor = 0;
  const stops = sorted
    .map((status) => {
      const start = total === 0 ? 0 : (cursor / total) * 100;
      cursor += status.count;
      const end = total === 0 ? 0 : (cursor / total) * 100;
      return `${color(status.statusCode)} ${start}% ${end}%`;
    })
    .join(", ");

  const background =
    total === 0 ? "conic-gradient(#e2e8f0 0% 100%)" : `conic-gradient(${stops})`;

  return (
    <div className="border-t px-6 py-5 lg:border-t-0">
      <h3 className="text-sm font-semibold tracking-tight">Status codes</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Every reading in the window, including invalid ones.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-5">
        <div className="relative h-28 w-28 shrink-0">
          <div
            className="h-28 w-28 rounded-full"
            style={{ background }}
            role="img"
            aria-label="Status code distribution"
          />
          <div className="absolute inset-[16px] flex flex-col items-center justify-center rounded-full bg-background">
            <span className="text-lg font-semibold tabular-nums">
              {formatNumber(total)}
            </span>
            <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
              readings
            </span>
          </div>
        </div>

        <ul className="min-w-[150px] flex-1 space-y-2">
          {sorted.map((status) => {
            const share = total === 0 ? 0 : status.count / total;
            return (
              <li key={status.statusCode} className="flex items-center gap-2 text-xs">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: color(status.statusCode) }}
                />
                <span className="w-9 font-mono text-[11px]">{status.statusCode}</span>
                <span className="min-w-0 flex-1 truncate text-muted-foreground">
                  {describe(status.statusCode)}
                </span>
                <span className="tabular-nums">{formatNumber(status.count)}</span>
                <span className="w-10 text-right tabular-nums text-muted-foreground">
                  {formatPercent(share, 0)}
                </span>
              </li>
            );
          })}
          {sorted.length === 0 ? (
            <li className="text-sm text-muted-foreground">No readings in this window.</li>
          ) : null}
        </ul>
      </div>

      {sorted.some((status) => status.statusCode === 999) ? (
        <p className="mt-3 text-[11px] text-muted-foreground">
          999 is not a valid HTTP status; it is excluded from availability.
        </p>
      ) : null}
    </div>
  );
}

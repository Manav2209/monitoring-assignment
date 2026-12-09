import { formatNumber, formatPercent } from "@/lib/format";
import type { StatusCount } from "@/lib/types";

function describe(code: number): string {
  if (code === 999) return "Invalid reading (excluded)";
  if (code === 500) return "Internal server error";
  if (code === 502) return "Bad gateway";
  if (code === 503) return "Service unavailable";
  if (code === 504) return "Gateway timeout";
  if (code >= 500) return "Server error";
  if (code >= 400) return "Client error";
  if (code >= 300) return "Redirect";
  if (code >= 200) return "OK";
  return "Informational";
}

function tone(code: number): string {
  if (code === 999) return "bg-slate-400";
  if (code >= 500) return "bg-rose-500";
  if (code >= 400) return "bg-amber-400";
  return "bg-emerald-500";
}

export function StatusBreakdown({
  statuses,
  total,
}: {
  statuses: StatusCount[];
  total: number;
}) {
  return (
    <div className="border-t border-slate-200 px-5 py-5">
      <div className="flex items-end justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Status codes</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Every reading in the current window, including invalid ones.
          </p>
        </div>
        <span className="text-xs text-slate-500">
          {formatNumber(total)} readings
        </span>
      </div>

      <ul className="mt-4 space-y-2.5">
        {statuses.map((status) => {
          const share = total === 0 ? 0 : status.count / total;
          return (
            <li key={status.statusCode} className="flex items-center gap-3">
              <span className="w-24 shrink-0 font-mono text-xs text-slate-700">
                {status.statusCode}
              </span>
              <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${tone(status.statusCode)}`}
                  style={{ width: `${Math.max(share * 100, 1)}%` }}
                />
              </div>
              <span className="w-16 shrink-0 text-right text-xs tabular-nums text-slate-600">
                {formatNumber(status.count)}
              </span>
              <span className="w-12 shrink-0 text-right text-xs tabular-nums text-slate-500">
                {formatPercent(share, 1)}
              </span>
            </li>
          );
        })}
        {statuses.length === 0 ? (
          <li className="text-sm text-slate-500">No readings in this window.</li>
        ) : null}
      </ul>

      <p className="mt-3 text-[11px] text-slate-400">
        {statuses
          .filter((status) => status.statusCode === 999)
          .map(() => "999 is not a valid HTTP status; it is excluded from availability.")
          .join(" ")}
      </p>
    </div>
  );
}

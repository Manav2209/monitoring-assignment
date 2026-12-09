import {
  availabilityTone,
  creditTier,
  formatDuration,
  formatMs,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import type { Incident } from "@/lib/types";

export function KpiGrid({
  checks,
  failures,
  availabilityValue,
  downtimeMinutes,
  incidents,
  p50,
  p95,
  p99,
  invalid,
}: {
  checks: number;
  failures: number;
  availabilityValue: number;
  downtimeMinutes: number;
  incidents: Incident[];
  p50: number | null;
  p95: number | null;
  p99: number | null;
  invalid: number;
}) {
  const tone = availabilityTone(availabilityValue);
  const credit = creditTier(availabilityValue);
  const longest = incidents.reduce(
    (max, incident) => Math.max(max, incident.durationMinutes),
    0,
  );

  return (
    <div className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-3">
      <div className={`rounded-xl border p-4 ${tone.bg}`}>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Availability
        </p>
        <p className={`mt-1 text-3xl font-semibold tabular-nums ${tone.text}`}>
          {checks === 0 ? "—" : formatPercent(availabilityValue)}
        </p>
        <p className={`mt-1 text-xs font-medium ${tone.text}`}>{tone.label}</p>
        <p className="mt-2 text-xs text-slate-500">
          {formatNumber(checks)} valid checks in this window
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Failed checks
        </p>
        <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">
          {formatNumber(failures)}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          ≈ {formatDuration(downtimeMinutes)} of observed downtime
        </p>
        <p className="mt-2 text-xs text-slate-500">
          {checks === 0 ? "—" : formatPercent(failures / checks, 2)} of valid checks
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Incidents
        </p>
        <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">
          {formatNumber(incidents.length)}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {incidents.length === 0
            ? "No clustered failures"
            : `Longest ${formatDuration(longest)}`}
        </p>
        <p className="mt-2 text-xs text-slate-500">
          Failures within 30 min are merged
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Latency
        </p>
        <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">
          {formatMs(p95)}
        </p>
        <p className="mt-1 text-xs text-slate-500">p95 response time</p>
        <p className="mt-2 text-xs text-slate-500">
          p50 {formatMs(p50)} · p99 {formatMs(p99)}
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Invalid readings
        </p>
        <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">
          {formatNumber(invalid)}
        </p>
        <p className="mt-1 text-xs text-slate-500">Excluded from availability</p>
        <p className="mt-2 text-xs text-slate-500">
          Kept visible in the logs with a flag
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Projected credit
        </p>
        <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">
          {credit}%
        </p>
        <p className="mt-1 text-xs text-slate-500">Illustrative SLA tier</p>
        <p className="mt-2 text-xs text-slate-500">
          Based on window availability, not a billing statement
        </p>
      </div>
    </div>
  );
}

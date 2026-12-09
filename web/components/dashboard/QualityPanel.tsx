import { formatNumber, formatPercent } from "@/lib/format";
import type { Dataset } from "@/lib/types";

export function QualityPanel({
  dataset,
  coverage,
}: {
  dataset: Dataset;
  coverage: number;
}) {
  const items = [
    ["Duplicates removed", formatNumber(dataset.duplicates_removed)],
    ["Invalid readings", formatNumber(dataset.invalid_rows)],
    ["Missing latency", formatNumber(dataset.missing_latency)],
    ["Negative latency", formatNumber(dataset.negative_latency)],
    ["Timestamps normalised", formatNumber(dataset.normalized_timestamps)],
    ["Units converted", formatNumber(dataset.normalized_units)],
    ["Rows rejected", formatNumber(dataset.rejected_rows)],
    ["Grid coverage", formatPercent(coverage / 100, 2)],
  ];

  return (
    <div className="border-t border-slate-200 px-5 py-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Data quality</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            What the upload function found and how it handled it.
          </p>
        </div>
        <span className="text-xs text-slate-500">per upload</span>
      </div>

      <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700">
          Rows received → check points stored
        </p>
        <p className="mt-1 text-lg font-semibold tabular-nums text-indigo-900">
          {formatNumber(dataset.raw_rows)}
          <span className="mx-2 text-indigo-400">→</span>
          {formatNumber(dataset.clean_rows)}
        </p>
        <p className="mt-1 text-xs text-indigo-700/80">
          Duplicate agent reports are collapsed to one check point per service per
          timestamp; invalid sensor readings stay in the logs but not in availability.
        </p>
      </div>

      <dl className="mt-4 grid gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(([label, value]) => (
          <div
            key={label}
            className="flex items-baseline justify-between gap-2 border-b border-slate-100 py-1.5"
          >
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="text-sm font-medium tabular-nums text-slate-800">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

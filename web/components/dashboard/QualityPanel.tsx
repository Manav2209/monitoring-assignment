import { formatNumber, formatPercent } from "@/lib/format";
import type { Dataset } from "@/lib/types";
import { Badge } from "@/components/ui/badge";

export function QualityPanel({
  dataset,
  coverage,
}: {
  dataset: Dataset;
  coverage: number;
}) {
  const raw = dataset.raw_rows;
  const cleanShare = raw === 0 ? 0 : (dataset.clean_rows / raw) * 100;
  const duplicateShare = raw === 0 ? 0 : (dataset.duplicates_removed / raw) * 100;
  const rejectedShare = raw === 0 ? 0 : (dataset.rejected_rows / raw) * 100;

  const items: Array<[string, string, string]> = [
    ["Duplicates removed", formatNumber(dataset.duplicates_removed), "agent-2 shadow reports"],
    ["Invalid readings", formatNumber(dataset.invalid_rows), "excluded from availability"],
    ["Missing latency", formatNumber(dataset.missing_latency), "kept, latency null"],
    ["Negative latency", formatNumber(dataset.negative_latency), "nulled and flagged"],
    ["Timestamps normalised", formatNumber(dataset.normalized_timestamps), "epoch + offset rows"],
    ["Units converted", formatNumber(dataset.normalized_units), "seconds → milliseconds"],
    ["Rows rejected", formatNumber(dataset.rejected_rows), "unusable required fields"],
    ["Grid coverage", formatPercent(coverage / 100, 2), "96 checks/service/day"],
  ];

  return (
    <div className="border-t px-6 py-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold tracking-tight">Data quality</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            What the upload function found and how it handled it.
          </p>
        </div>
        <Badge variant="secondary">per upload</Badge>
      </div>

      <div className="mt-4 rounded-lg border bg-muted/40 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Rows received → check points stored
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {formatNumber(dataset.raw_rows)}
              <span className="mx-2 text-muted-foreground/50">→</span>
              {formatNumber(dataset.clean_rows)}
            </p>
          </div>
          <Badge
            variant="outline"
            className="border-emerald-200 bg-emerald-50 font-normal text-emerald-700"
          >
            {formatPercent(coverage / 100, 2)} coverage
          </Badge>
        </div>

        <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-primary"
            style={{ width: `${cleanShare}%` }}
            title={`${formatNumber(dataset.clean_rows)} stored`}
          />
          <div
            className="h-full bg-muted-foreground/30"
            style={{ width: `${duplicateShare}%` }}
            title={`${formatNumber(dataset.duplicates_removed)} duplicates`}
          />
          <div
            className="h-full bg-destructive/70"
            style={{ width: `${rejectedShare}%` }}
            title={`${formatNumber(dataset.rejected_rows)} rejected`}
          />
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-primary" />
            stored {formatNumber(dataset.clean_rows)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-muted-foreground/30" />
            duplicates {formatNumber(dataset.duplicates_removed)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-destructive/70" />
            rejected {formatNumber(dataset.rejected_rows)}
          </span>
        </div>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          Duplicate agent reports collapse to one check point per service per
          timestamp; invalid sensor readings stay in the logs but not in availability.
        </p>
      </div>

      <dl className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(([label, value, hint]) => (
          <div key={label} className="rounded-md border bg-background p-3">
            <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {label}
            </dt>
            <dd className="mt-0.5 text-base font-semibold tabular-nums">{value}</dd>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>
          </div>
        ))}
      </dl>
    </div>
  );
}

import Link from "next/link";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import type { Dataset } from "@/lib/types";

function datasetDays(dataset: Dataset): number {
  const start = new Date(dataset.range_start).getTime();
  const end = new Date(dataset.range_end).getTime();
  return Math.max(1, Math.round((end - start) / 86_400_000) + 1);
}

export function DatasetList({ datasets }: { datasets: Dataset[] }) {
  if (datasets.length === 0) {
    return (
      <div className="card p-6 text-sm text-slate-600">
        <p className="font-medium text-slate-800">No uploads yet</p>
        <p className="mt-1">
          Upload one of the provided files (for example{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">
            monitoring_checks_9d_seed101.csv
          </code>
          ) to build the first dashboard.
        </p>
      </div>
    );
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
        <h3 className="text-sm font-semibold text-slate-800">Uploaded datasets</h3>
        <span className="text-xs text-slate-500">
          {datasets.length} {datasets.length === 1 ? "dataset" : "datasets"}
        </span>
      </div>

      <ul className="divide-y divide-slate-100">
        {datasets.map((dataset, index) => (
          <li key={dataset.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-medium text-slate-900">
                  {dataset.filename}
                </p>
                {index === 0 ? (
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                    latest
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {formatDate(dataset.range_start)} → {formatDate(dataset.range_end)} ·{" "}
                {datasetDays(dataset)} days · {formatNumber(dataset.clean_rows)} checks ·{" "}
                {dataset.services.length} services · uploaded{" "}
                {formatDateTime(dataset.uploaded_at)}
              </p>
            </div>
            <Link
              href={`/d/${dataset.id}`}
              className="button-secondary shrink-0"
            >
              Open dashboard
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

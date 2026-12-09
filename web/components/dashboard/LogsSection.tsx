import Link from "next/link";
import { buildQuery, type ParsedDashboardFilters } from "@/lib/filters";
import {
  flagLabel,
  formatDateTime,
  formatMs,
  formatNumber,
  statusTone,
} from "@/lib/format";
import type { CheckRecord, Dataset } from "@/lib/types";

export const LOG_PAGE_SIZE = 50;

export function LogsSection({
  dataset,
  filters,
  rows,
  total,
  agents,
}: {
  dataset: Dataset;
  filters: ParsedDashboardFilters;
  rows: CheckRecord[];
  total: number;
  agents: string[];
}) {
  const base = `/d/${dataset.id}`;
  const pageCount = Math.max(1, Math.ceil(total / LOG_PAGE_SIZE));
  const page = Math.min(filters.page, pageCount);
  const first = total === 0 ? 0 : (page - 1) * LOG_PAGE_SIZE + 1;
  const last = Math.min(page * LOG_PAGE_SIZE, total);

  const dayHref = `${base}?${buildQuery(filters, {
    mode: "day",
    date: filters.date ?? filters.from ?? formatDateValue(filters.fromDate),
    page: 1,
  })}`;
  const rangeHref = `${base}?${buildQuery(filters, {
    mode: "range",
    from: filters.from ?? formatDateValue(filters.fromDate),
    to: filters.to ?? formatDateValue(new Date(filters.toDate.getTime() - 1)),
    page: 1,
  })}`;

  return (
    <section className="card mt-6 overflow-hidden">
      <div className="border-b border-slate-200 px-5 py-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Check logs</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {formatNumber(total)} matching readings · times are UTC · stats above use
              the date range and service filter only.
            </p>
          </div>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-500">
            filtered
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Link
            href={dayHref}
            className={
              filters.mode === "day"
                ? "rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                : "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            }
          >
            Single day
          </Link>
          <Link
            href={rangeHref}
            className={
              filters.mode === "range"
                ? "rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                : "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            }
          >
            Date range
          </Link>
        </div>

        <form method="get" action={base} className="mt-3 grid gap-3 md:grid-cols-6">
          <input type="hidden" name="mode" value={filters.mode} />

          {filters.mode === "day" ? (
            <label className="md:col-span-2">
              <span className="label">Day (UTC)</span>
              <input
                type="date"
                name="date"
                defaultValue={filters.date ?? ""}
                className="input"
              />
            </label>
          ) : (
            <>
              <label className="md:col-span-1">
                <span className="label">From (UTC)</span>
                <input
                  type="date"
                  name="from"
                  defaultValue={filters.from ?? ""}
                  className="input"
                />
              </label>
              <label className="md:col-span-1">
                <span className="label">To (UTC)</span>
                <input
                  type="date"
                  name="to"
                  defaultValue={filters.to ?? ""}
                  className="input"
                />
              </label>
            </>
          )}

          <label className={filters.mode === "day" ? "md:col-span-1" : "md:col-span-1"}>
            <span className="label">Service</span>
            <select name="service" defaultValue={filters.service ?? ""} className="input">
              <option value="">All services</option>
              {dataset.services.map((service) => (
                <option key={service.serviceId} value={service.serviceId}>
                  {service.serviceName}
                </option>
              ))}
            </select>
          </label>

          <label className={filters.mode === "day" ? "md:col-span-1" : "md:col-span-1"}>
            <span className="label">Result</span>
            <select name="result" defaultValue={filters.result} className="input">
              <option value="all">All readings</option>
              <option value="success">Successful</option>
              <option value="failure">Failed</option>
              <option value="invalid">Invalid</option>
            </select>
          </label>

          <label className={filters.mode === "day" ? "md:col-span-1" : "md:col-span-1"}>
            <span className="label">Agent</span>
            <select name="agent" defaultValue={filters.agent ?? ""} className="input">
              <option value="">All agents</option>
              {agents.map((agent) => (
                <option key={agent} value={agent}>
                  {agent}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-end gap-2">
            <button type="submit" className="button-primary w-full">
              Apply
            </button>
            <Link href={base} className="button-secondary">
              Reset
            </Link>
          </div>
        </form>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-left text-sm">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-2.5 font-semibold">Timestamp (UTC)</th>
              <th className="px-4 py-2.5 font-semibold">Service</th>
              <th className="px-4 py-2.5 font-semibold">Status</th>
              <th className="px-4 py-2.5 text-right font-semibold">Latency</th>
              <th className="px-4 py-2.5 font-semibold">Agent</th>
              <th className="px-4 py-2.5 font-semibold">Region</th>
              <th className="px-4 py-2.5 font-semibold">Flags</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr
                key={row.id}
                className={row.is_valid ? "hover:bg-slate-50/70" : "bg-slate-50/80"}
              >
                <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-slate-600">
                  {formatDateTime(row.checked_at)}
                </td>
                <td className="px-4 py-2.5">
                  <p className="font-medium text-slate-900">{row.service_name}</p>
                  <p className="text-[11px] text-slate-500">{row.service_id}</p>
                </td>
                <td className="px-4 py-2.5">
                  <span
                    className={`inline-flex rounded border px-1.5 py-0.5 font-mono text-[11px] ${statusTone(row.status_code, row.is_valid)}`}
                  >
                    {row.status_code}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-slate-700">
                  {formatMs(row.latency_ms)}
                </td>
                <td className="px-4 py-2.5 text-xs text-slate-600">
                  {row.agent ?? "—"}
                </td>
                <td className="px-4 py-2.5 text-xs text-slate-600">
                  {row.region ?? "—"}
                </td>
                <td className="px-4 py-2.5">
                  {row.flags.length === 0 ? (
                    <span className="text-xs text-slate-400">—</span>
                  ) : (
                    <span className="flex flex-wrap gap-1">
                      {row.flags.map((flag) => (
                        <span
                          key={flag}
                          className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-600"
                        >
                          {flagLabel(flag)}
                        </span>
                      ))}
                    </span>
                  )}
                </td>
              </tr>
            ))}

            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    No readings match these filters.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Try a wider date range or clear the service/result filters.
                  </p>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3">
        <p className="text-xs text-slate-500">
          Showing {formatNumber(first)}–{formatNumber(last)} of {formatNumber(total)}
        </p>

        <div className="flex items-center gap-2">
          {page > 1 ? (
            <Link
              href={`${base}?${buildQuery(filters, { page: page - 1 })}`}
              className="button-secondary"
            >
              Previous
            </Link>
          ) : (
            <span className="button-secondary cursor-not-allowed opacity-50">
              Previous
            </span>
          )}
          <span className="text-xs tabular-nums text-slate-500">
            Page {page} / {pageCount}
          </span>
          {page < pageCount ? (
            <Link
              href={`${base}?${buildQuery(filters, { page: page + 1 })}`}
              className="button-secondary"
            >
              Next
            </Link>
          ) : (
            <span className="button-secondary cursor-not-allowed opacity-50">
              Next
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

function formatDateValue(value: Date): string {
  return value.toISOString().slice(0, 10);
}

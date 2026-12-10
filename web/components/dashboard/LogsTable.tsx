"use client";

import { useState } from "react";
import { LOG_PAGE_SIZE } from "@/lib/constants";
import {
  flagLabel,
  formatDateTime,
  formatMs,
  formatNumber,
  statusTone,
} from "@/lib/format";
import type { CheckRecord, ResultFilter } from "@/lib/types";

export function LogsTable({
  base,
  datasetId,
  from,
  to,
  service,
  result,
  agent,
  filterQuery,
  initialRows,
  initialTotal,
  initialPage,
}: {
  base: string;
  datasetId: string;
  from: string;
  to: string;
  service: string | null;
  result: ResultFilter;
  agent: string | null;
  filterQuery: string;
  initialRows: CheckRecord[];
  initialTotal: number;
  initialPage: number;
}) {
  const [rows, setRows] = useState(initialRows);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(initialPage);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pageCount = Math.max(1, Math.ceil(total / LOG_PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), pageCount);
  const first = total === 0 ? 0 : (safePage - 1) * LOG_PAGE_SIZE + 1;
  const last = Math.min(safePage * LOG_PAGE_SIZE, total);

  async function goToPage(next: number) {
    const target = Math.min(Math.max(1, next), pageCount);
    if (target === page || pending) return;

    setPending(true);
    setError(null);

    const params = new URLSearchParams({
      datasetId,
      from,
      to,
      page: String(target),
    });
    if (service) params.set("service", service);
    if (result !== "all") params.set("result", result);
    if (agent) params.set("agent", agent);

    try {
      const response = await fetch(`/api/checks?${params.toString()}`, {
        cache: "no-store",
      });
      const payload = (await response.json()) as {
        rows?: CheckRecord[];
        total?: number;
        error?: string;
      };

      if (!response.ok || payload.rows === undefined || payload.total === undefined) {
        throw new Error(payload.error ?? `Request failed (HTTP ${response.status})`);
      }

      setRows(payload.rows);
      setTotal(payload.total);
      setPage(target);

      const urlParams = new URLSearchParams(filterQuery);
      if (target > 1) urlParams.set("page", String(target));
      else urlParams.delete("page");
      window.history.replaceState(null, "", `${base}?${urlParams.toString()}`);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not load that page.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="overflow-x-auto" aria-busy={pending}>
        <table
          className={`w-full min-w-[900px] border-collapse text-left text-sm transition-opacity ${
            pending ? "opacity-50" : ""
          }`}
        >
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

      {error !== null ? (
        <p className="border-t border-rose-200 bg-rose-50 px-5 py-2 text-xs text-rose-700">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3">
        <p className="text-xs text-slate-500">
          Showing {formatNumber(first)}–{formatNumber(last)} of {formatNumber(total)}
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            className="button-secondary disabled:cursor-not-allowed disabled:opacity-50"
            onClick={() => goToPage(safePage - 1)}
            disabled={pending || safePage <= 1}
          >
            Previous
          </button>
          <span className="text-xs tabular-nums text-slate-500">
            Page {safePage} / {pageCount}
          </span>
          <button
            type="button"
            className="button-secondary disabled:cursor-not-allowed disabled:opacity-50"
            onClick={() => goToPage(safePage + 1)}
            disabled={pending || safePage >= pageCount}
          >
            {pending ? "Loading…" : "Next"}
          </button>
        </div>
      </div>
    </>
  );
}

"use client";

import { useState } from "react";
import { formatDateTime, formatDuration, formatNumber } from "@/lib/format";
import type { Incident } from "@/lib/types";

const PAGE_SIZE = 6;

export function IncidentList({ incidents }: { incidents: Incident[] }) {
  const [page, setPage] = useState(1);

  const pageCount = Math.max(1, Math.ceil(incidents.length / PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pageCount);
  const start = (current - 1) * PAGE_SIZE;
  const visible = incidents.slice(start, start + PAGE_SIZE);
  const first = incidents.length === 0 ? 0 : start + 1;
  const last = Math.min(start + PAGE_SIZE, incidents.length);

  return (
    <div className="border-t border-slate-200 px-5 py-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Incidents</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Failure clusters with at most 30 minutes between checks.
          </p>
        </div>
        <span className="text-xs text-slate-500">
          {formatNumber(incidents.length)}{" "}
          {incidents.length === 1 ? "incident" : "incidents"}
        </span>
      </div>

      {visible.length === 0 ? (
        <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          No incidents in this window.
        </p>
      ) : (
        <ul className="mt-4 grid gap-2 lg:grid-cols-2">
          {visible.map((incident) => (
            <li
              key={`${incident.serviceId}-${incident.start}`}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-900">
                  {incident.serviceName}
                </p>
                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-700">
                  {formatDuration(incident.durationMinutes)}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                {formatDateTime(incident.start)} → {formatDateTime(incident.end)}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                <span>
                  {incident.failures} failed{" "}
                  {incident.failures === 1 ? "check" : "checks"}
                </span>
                <span aria-hidden="true">·</span>
                {incident.statusCodes.map((code) => (
                  <span
                    key={code}
                    className="rounded border border-rose-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-rose-700"
                  >
                    {code}
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      {incidents.length > PAGE_SIZE ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <p className="text-xs text-slate-500">
            Showing {formatNumber(first)}–{formatNumber(last)} of{" "}
            {formatNumber(incidents.length)}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="button-secondary disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() => setPage(current - 1)}
              disabled={current <= 1}
            >
              Previous
            </button>
            <span className="text-xs tabular-nums text-slate-500">
              Page {current} / {pageCount}
            </span>
            <button
              type="button"
              className="button-secondary disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() => setPage(current + 1)}
              disabled={current >= pageCount}
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

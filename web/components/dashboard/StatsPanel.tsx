"use client";

import { useEffect, useState, type ReactNode } from "react";

export function StatsPanel({
  summary,
  children,
}: {
  summary: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
    const stored = window.localStorage.getItem("sla-stats-open");
    if (stored !== null) setOpen(stored === "true");
  }, []);

  function toggle() {
    setOpen((current) => {
      const next = !current;
      if (hydrated) window.localStorage.setItem("sla-stats-open", String(next));
      return next;
    });
  }

  return (
    <section className="card overflow-hidden">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="stats-content"
        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-slate-50"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Overview</h2>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">
              filtered
            </span>
          </div>
          <div className="mt-1 truncate text-xs text-slate-500">{summary}</div>
        </div>
        <span className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-slate-500">
          {open ? "Collapse" : "Expand"}
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
              clipRule="evenodd"
            />
          </svg>
        </span>
      </button>

      <div id="stats-content" hidden={!open} className="border-t border-slate-200">
        {children}
      </div>
    </section>
  );
}

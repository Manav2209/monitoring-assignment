"use client";

import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { formatDateTime, formatDuration, formatNumber } from "@/lib/format";
import type { Incident } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const PAGE_SIZE = 6;

function durationTone(minutes: number): string {
  if (minutes >= 60) return "border-rose-200 bg-rose-50 text-rose-700";
  if (minutes >= 30) return "border-amber-200 bg-amber-50 text-amber-700";
  return "border-border bg-muted text-muted-foreground";
}

export function IncidentList({ incidents }: { incidents: Incident[] }) {
  const [page, setPage] = useState(1);

  const pageCount = Math.max(1, Math.ceil(incidents.length / PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pageCount);
  const start = (current - 1) * PAGE_SIZE;
  const visible = incidents.slice(start, start + PAGE_SIZE);
  const first = incidents.length === 0 ? 0 : start + 1;
  const last = Math.min(start + PAGE_SIZE, incidents.length);

  return (
    <div className="border-t px-6 py-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold tracking-tight">Incidents</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Failure clusters with at least 2 failed checks and at most 30 minutes
            between them. Isolated failures stay in the failure count.
          </p>
        </div>
        <Badge variant="secondary">
          {formatNumber(incidents.length)}{" "}
          {incidents.length === 1 ? "incident" : "incidents"}
        </Badge>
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
              className="rounded-lg border bg-background p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <TriangleAlert className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <p className="truncate text-sm font-medium">{incident.serviceName}</p>
                </div>
                <Badge
                  variant="outline"
                  className={`font-normal ${durationTone(incident.durationMinutes)}`}
                >
                  {formatDuration(incident.durationMinutes)}
                </Badge>
              </div>

              <p className="mt-1.5 text-xs text-muted-foreground">
                {formatDateTime(incident.start)} → {formatDateTime(incident.end)}
              </p>

              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span>
                  {incident.failures} failed{" "}
                  {incident.failures === 1 ? "check" : "checks"}
                </span>
                <span aria-hidden="true">·</span>
                {incident.statusCodes.map((code) => (
                  <Badge
                    key={code}
                    variant="outline"
                    className="border-rose-200 bg-rose-50 px-1.5 py-0 font-mono text-[10px] font-normal text-rose-700"
                  >
                    {code}
                  </Badge>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      {incidents.length > PAGE_SIZE ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <p className="text-xs text-muted-foreground">
            Showing {formatNumber(first)}–{formatNumber(last)} of{" "}
            {formatNumber(incidents.length)}
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage(current - 1)}
              disabled={current <= 1}
            >
              Previous
            </Button>
            <span className="text-xs tabular-nums text-muted-foreground">
              {current} / {pageCount}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage(current + 1)}
              disabled={current >= pageCount}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

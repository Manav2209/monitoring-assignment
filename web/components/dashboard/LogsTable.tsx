"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { LOG_PAGE_SIZE } from "@/lib/constants";
import {
  flagLabel,
  formatDateTime,
  formatMs,
  formatNumber,
  statusTone,
} from "@/lib/format";
import type { CheckRecord, ResultFilter } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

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
      <div className={`border-t ${pending ? "opacity-60" : ""}`} aria-busy={pending}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">Timestamp (UTC)</TableHead>
              <TableHead>Service</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Latency</TableHead>
              <TableHead>Agent</TableHead>
              <TableHead>Region</TableHead>
              <TableHead className="pr-6">Flags</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="whitespace-nowrap pl-6 font-mono text-xs text-muted-foreground">
                  {formatDateTime(row.checked_at)}
                </TableCell>
                <TableCell>
                  <p className="font-medium">{row.service_name}</p>
                  <p className="text-xs text-muted-foreground">{row.service_id}</p>
                </TableCell>
                <TableCell>
                  <Badge
                    variant="outline"
                    className={`font-mono font-normal ${statusTone(row.status_code, row.is_valid)}`}
                  >
                    {row.status_code}
                  </Badge>
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {formatMs(row.latency_ms)}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {row.agent ?? "—"}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {row.region ?? "—"}
                </TableCell>
                <TableCell className="pr-6">
                  {row.flags.length === 0 ? (
                    <span className="text-xs text-muted-foreground/50">—</span>
                  ) : (
                    <span className="flex flex-wrap gap-1">
                      {row.flags.map((flag) => (
                        <Badge
                          key={flag}
                          variant="secondary"
                          className="px-1.5 py-0 text-[10px] font-normal"
                        >
                          {flagLabel(flag)}
                        </Badge>
                      ))}
                    </span>
                  )}
                </TableCell>
              </TableRow>
            ))}

            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-14 text-center">
                  <p className="text-sm font-medium">No readings match these filters.</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Try a wider date range or clear the service/result filters.
                  </p>
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>

      {error !== null ? (
        <p className="border-t border-destructive/20 bg-destructive/5 px-6 py-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t px-6 py-3">
        <p className="text-xs text-muted-foreground">
          Showing {formatNumber(first)}–{formatNumber(last)} of {formatNumber(total)}
        </p>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => goToPage(safePage - 1)}
            disabled={pending || safePage <= 1}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Previous
          </Button>
          <span className="text-xs tabular-nums text-muted-foreground">
            {safePage} / {pageCount}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => goToPage(safePage + 1)}
            disabled={pending || safePage >= pageCount}
          >
            {pending ? "Loading…" : "Next"}
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </>
  );
}

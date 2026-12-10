import {
  availability,
  availabilityTone,
  formatDuration,
  formatMs,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import type { Incident, ServiceStats } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function initials(serviceName: string): string {
  const parts = serviceName.split(/[\s-_]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return serviceName.slice(0, 2).toUpperCase();
}

export function ServiceTable({
  services,
  incidents,
}: {
  services: ServiceStats[];
  incidents: Incident[];
}) {
  const rows = services
    .map((service) => ({
      ...service,
      availability: availability(service.checks, service.failures),
      downtime: service.failures * 15,
      incidentCount: incidents.filter(
        (incident) => incident.serviceId === service.serviceId,
      ).length,
    }))
    .sort(
      (left, right) =>
        left.availability - right.availability ||
        left.serviceId.localeCompare(right.serviceId),
    );

  return (
    <div className="border-t">
      <div className="px-6 pb-3 pt-5">
        <h3 className="text-sm font-semibold tracking-tight">Service availability</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Bar is window availability; the tick marks the 99.9% target. Worst first.
        </p>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-6">Service</TableHead>
            <TableHead>Availability</TableHead>
            <TableHead className="text-right">Checks</TableHead>
            <TableHead className="text-right">Failures</TableHead>
            <TableHead className="text-right">Downtime</TableHead>
            <TableHead className="text-right">Incidents</TableHead>
            <TableHead className="text-right">p95</TableHead>
            <TableHead className="pr-6 text-right">p99</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const tone = availabilityTone(row.availability);
            return (
              <TableRow key={row.serviceId}>
                <TableCell className="pl-6">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border bg-muted text-[10px] font-semibold text-muted-foreground">
                      {initials(row.serviceName)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{row.serviceName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {row.serviceId}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2.5">
                    <div className="relative h-2 w-28 overflow-visible rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full ${tone.bar}`}
                        style={{
                          width: `${Math.max(row.availability * 100, row.checks === 0 ? 0 : 2)}%`,
                        }}
                      />
                      <span
                        className="absolute -top-1 h-4 w-px bg-muted-foreground/50"
                        style={{ left: "99.9%" }}
                        title="99.9% target"
                      />
                    </div>
                    <span className="text-sm font-medium tabular-nums">
                      {row.checks === 0 ? "—" : formatPercent(row.availability)}
                    </span>
                    <Badge
                      variant="outline"
                      className={`font-normal ${
                        row.checks === 0
                          ? "text-muted-foreground"
                          : `${tone.bg} ${tone.text}`
                      }`}
                    >
                      {row.checks === 0 ? "no data" : tone.label}
                    </Badge>
                  </div>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatNumber(row.checks)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatNumber(row.failures)}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {formatDuration(row.downtime)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.incidentCount}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground whitespace-nowrap">
                  {formatMs(row.p95)}
                </TableCell>
                <TableCell className="pr-6 text-right tabular-nums text-muted-foreground whitespace-nowrap">
                  {formatMs(row.p99)}
                </TableCell>
              </TableRow>
            );
          })}
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                No checks match the current filters.
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
    </div>
  );
}

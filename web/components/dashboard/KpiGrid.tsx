import type { ReactNode } from "react";
import {
  Ban,
  CheckCircle2,
  Clock3,
  Percent,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import {
  availabilityTone,
  creditTier,
  formatDuration,
  formatMs,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import type { Incident } from "@/lib/types";
import { Badge } from "@/components/ui/badge";

function MetricCell({
  icon,
  label,
  value,
  hint,
  footer,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  hint: string;
  footer: string;
}) {
  return (
    <div className="rounded-lg border bg-background p-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span className="text-muted-foreground">{icon}</span>
      </div>
      <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      <p className="mt-2 text-xs text-muted-foreground/80">{footer}</p>
    </div>
  );
}

export function KpiGrid({
  checks,
  failures,
  availabilityValue,
  downtimeMinutes,
  incidents,
  p50,
  p95,
  p99,
  invalid,
}: {
  checks: number;
  failures: number;
  availabilityValue: number;
  downtimeMinutes: number;
  incidents: Incident[];
  p50: number | null;
  p95: number | null;
  p99: number | null;
  invalid: number;
}) {
  const tone = availabilityTone(availabilityValue);
  const noData = checks === 0;
  const credit = creditTier(availabilityValue);
  const longest = incidents.reduce(
    (max, incident) => Math.max(max, incident.durationMinutes),
    0,
  );

  return (
    <div className="grid gap-3 p-6 sm:grid-cols-2 lg:grid-cols-3">
      <div className="rounded-lg border bg-background p-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-muted-foreground">Availability</p>
          <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
        </div>
        <p className={`mt-2 text-3xl font-semibold tracking-tight tabular-nums ${noData ? "text-muted-foreground" : tone.text}`}>
          {noData ? "—" : formatPercent(availabilityValue)}
        </p>
        <div className="mt-1.5">
          <Badge
            variant="outline"
            className={`font-normal ${noData ? "text-muted-foreground" : `${tone.bg} ${tone.text}`}`}
          >
            {noData ? "no data" : tone.label}
          </Badge>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className={`h-full rounded-full ${tone.bar}`}
            style={{
              width: `${Math.max(availabilityValue * 100, checks === 0 ? 0 : 2)}%`,
            }}
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {formatNumber(checks)} valid checks · 99.9% target
        </p>
      </div>

      <MetricCell
        icon={<XCircle className="h-4 w-4" />}
        label="Failed checks"
        value={formatNumber(failures)}
        hint={`≈ ${formatDuration(downtimeMinutes)} of observed downtime`}
        footer={
          checks === 0
            ? "No checks in this window"
            : `${formatPercent(failures / checks, 2)} of valid checks`
        }
      />

      <MetricCell
        icon={<TriangleAlert className="h-4 w-4" />}
        label="Incidents"
        value={formatNumber(incidents.length)}
        hint={
          incidents.length === 0
            ? "No clustered failures"
            : `Longest ${formatDuration(longest)}`
        }
        footer="2+ failed checks within 30 minutes"
      />

      <MetricCell
        icon={<Clock3 className="h-4 w-4" />}
        label="Latency"
        value={formatMs(p95)}
        hint="p95 response time"
        footer={`p50 ${formatMs(p50)} · p99 ${formatMs(p99)}`}
      />

      <MetricCell
        icon={<Ban className="h-4 w-4" />}
        label="Invalid readings"
        value={formatNumber(invalid)}
        hint="Excluded from availability"
        footer="Visible in the logs with a flag"
      />

      <MetricCell
        icon={<Percent className="h-4 w-4" />}
        label="Projected credit"
        value={noData ? "—" : `${credit}%`}
        hint="Illustrative SLA tier"
        footer="Window-based, not a billing statement"
      />
    </div>
  );
}

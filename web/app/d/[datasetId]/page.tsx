import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { AvailabilityHeatmap } from "@/components/dashboard/AvailabilityHeatmap";
import { AvailabilityTrend } from "@/components/dashboard/AvailabilityTrend";
import { IncidentList } from "@/components/dashboard/IncidentList";
import { KpiGrid } from "@/components/dashboard/KpiGrid";
import { LogsSection } from "@/components/dashboard/LogsSection";
import { QualityPanel } from "@/components/dashboard/QualityPanel";
import { ServiceTable } from "@/components/dashboard/ServiceTable";
import { StatsPanel } from "@/components/dashboard/StatsPanel";
import { StatusBreakdown } from "@/components/dashboard/StatusBreakdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LOG_PAGE_SIZE } from "@/lib/constants";
import { clusterIncidents } from "@/lib/incidents";
import { parseFilters } from "@/lib/filters";
import { formatDate, formatNumber, formatPercent } from "@/lib/format";
import { getDashboardData, getDataset } from "@/lib/queries";
import type { Dataset } from "@/lib/types";

export const dynamic = "force-dynamic";

const SLOT_MS = 15 * 60 * 1000;
const MAX_HEATMAP_DAYS = 180;

export default async function DashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ datasetId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { datasetId } = await params;
  const resolvedSearchParams = await searchParams;

  let dataset: Dataset | null = null;
  try {
    dataset = await getDataset(datasetId);
  } catch (caught) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">The database is not reachable</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              Configure <code className="rounded bg-muted px-1">DATABASE_URL</code> and
              apply the schema before opening a dashboard.
            </p>
            <p className="break-all text-xs">
              {caught instanceof Error ? caught.message : "Unknown database error."}
            </p>
            <Button variant="outline" asChild>
              <Link href="/">Back to uploads</Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (dataset === null) notFound();

  const filters = parseFilters(resolvedSearchParams, dataset);
  const scope = {
    datasetId: dataset.id,
    from: filters.fromDate,
    to: filters.toDate,
    serviceId: filters.service,
  };

  const data = await getDashboardData(
    scope,
    { result: filters.result, agent: filters.agent },
    filters.page,
    LOG_PAGE_SIZE,
  );

  const { overall, services, daily, statuses, failures, agents, logs } = data;

  const incidents = clusterIncidents(failures);
  const availabilityValue =
    overall.checks === 0
      ? 0
      : (overall.checks - overall.failures) / overall.checks;
  const downtimeMinutes = overall.failures * 15;
  const readingCount = statuses.reduce((sum, status) => sum + status.count, 0);

  const rangeStart = new Date(dataset.range_start).getTime();
  const rangeEnd = new Date(dataset.range_end).getTime();
  const slots = Math.floor((rangeEnd - rangeStart) / SLOT_MS) + 1;
  const expected = slots * dataset.services.length;
  const coverage = expected > 0 ? (dataset.clean_rows / expected) * 100 : 0;

  const days = enumerateDays(filters.fromDate, filters.toDate);
  const datasetDays = Math.max(1, Math.round((rangeEnd - rangeStart) / 86_400_000) + 1);
  const rangeLabel =
    filters.mode === "day"
      ? `${filters.date} (UTC)`
      : `${filters.from} → ${filters.to} (UTC)`;

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-4">
        <Button variant="ghost" size="sm" asChild className="-ml-2 h-8 px-2 text-muted-foreground">
          <Link href="/">
            <ArrowLeft className="h-4 w-4" />
            Uploads
          </Link>
        </Button>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">
              {dataset.filename}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {formatDate(dataset.range_start)} → {formatDate(dataset.range_end)} ·{" "}
              {datasetDays} days · {dataset.services.length} services ·{" "}
              {formatNumber(dataset.clean_rows)} check points
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge variant="outline" className="font-normal">
                UTC
              </Badge>
              <Badge
                variant="outline"
                className="border-emerald-200 bg-emerald-50 font-normal text-emerald-700"
              >
                {formatPercent(coverage / 100, 2)} grid coverage
              </Badge>
              <Badge variant="secondary" className="font-normal">
                {formatNumber(dataset.duplicates_removed)} duplicates removed
              </Badge>
              <Badge variant="secondary" className="font-normal">
                {datasetDays} days
              </Badge>
            </div>
          </div>

          <Button variant="outline" asChild>
            <Link href="/">
              <Plus className="h-4 w-4" />
              New upload
            </Link>
          </Button>
        </div>
      </header>

      {overall.checks === 0 ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No valid checks fall inside <strong>{rangeLabel}</strong>. Try a wider range or
          a different service.
        </div>
      ) : null}

      <StatsPanel
        summary={
          <span>
            <strong className="font-medium text-foreground">
              {overall.checks === 0 ? "No data" : formatPercent(availabilityValue)}
            </strong>{" "}
            availability · {formatNumber(overall.failures)} failures ·{" "}
            {incidents.length} incidents · {rangeLabel}
            {filters.service === null ? " · all services" : ` · ${filters.service}`}
          </span>
        }
      >
        <KpiGrid
          checks={overall.checks}
          failures={overall.failures}
          availabilityValue={availabilityValue}
          downtimeMinutes={downtimeMinutes}
          incidents={incidents}
          p50={overall.p50}
          p95={overall.p95}
          p99={overall.p99}
          invalid={overall.invalid}
        />

        <ServiceTable services={services} incidents={incidents} />

        <div className="grid border-t lg:grid-cols-3">
          <div className="lg:col-span-2">
            <AvailabilityTrend cells={daily} />
          </div>
          <div className="lg:border-l">
            <StatusBreakdown statuses={statuses} total={readingCount} />
          </div>
        </div>

        <AvailabilityHeatmap
          days={days}
          services={
            filters.service === null
              ? dataset.services
              : dataset.services.filter(
                  (service) => service.serviceId === filters.service,
                )
          }
          cells={daily}
        />

        <IncidentList incidents={incidents} />
        <QualityPanel dataset={dataset} coverage={coverage} />
      </StatsPanel>

      <LogsSection
        dataset={dataset}
        filters={filters}
        rows={logs.rows}
        total={logs.total}
        agents={agents}
      />

      <footer className="border-t pt-4 text-xs text-muted-foreground">
        Stats reflect the selected date range and service. Result and agent filters
        apply to the logs table only.
      </footer>
    </main>
  );
}

function enumerateDays(from: Date, toExclusive: Date): string[] {
  const days: string[] = [];
  const cursor = new Date(from.getTime());

  while (cursor < toExclusive && days.length < MAX_HEATMAP_DAYS) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return days;
}

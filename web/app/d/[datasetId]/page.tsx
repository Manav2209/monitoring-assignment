import Link from "next/link";
import { notFound } from "next/navigation";
import { AvailabilityHeatmap } from "@/components/dashboard/AvailabilityHeatmap";
import { IncidentList } from "@/components/dashboard/IncidentList";
import { KpiGrid } from "@/components/dashboard/KpiGrid";
import { LogsSection, LOG_PAGE_SIZE } from "@/components/dashboard/LogsSection";
import { QualityPanel } from "@/components/dashboard/QualityPanel";
import { ServiceTable } from "@/components/dashboard/ServiceTable";
import { StatsPanel } from "@/components/dashboard/StatsPanel";
import { StatusBreakdown } from "@/components/dashboard/StatusBreakdown";
import { clusterIncidents } from "@/lib/incidents";
import { parseFilters } from "@/lib/filters";
import {
  formatDate,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import {
  getAgentOptions,
  getChecks,
  getDailyAvailability,
  getDataset,
  getFailureRows,
  getOverallStats,
  getServiceStats,
  getStatusBreakdown,
} from "@/lib/queries";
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
        <div className="card border-amber-200 bg-amber-50 p-6">
          <h1 className="text-lg font-semibold text-amber-900">
            The database is not reachable
          </h1>
          <p className="mt-2 text-sm text-amber-800">
            Configure <code className="rounded bg-amber-100 px-1">DATABASE_URL</code>{" "}
            and apply the schema before opening a dashboard.
          </p>
          <p className="mt-2 break-all text-xs text-amber-700">
            {caught instanceof Error ? caught.message : "Unknown database error."}
          </p>
          <Link href="/" className="button-secondary mt-4">
            Back to uploads
          </Link>
        </div>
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

  const [overall, services, daily, statuses, failures, agents, logs] =
    await Promise.all([
      getOverallStats(scope),
      getServiceStats(scope),
      getDailyAvailability(scope),
      getStatusBreakdown(scope),
      getFailureRows(scope),
      getAgentOptions(dataset.id),
      getChecks(
        scope,
        { result: filters.result, agent: filters.agent },
        filters.page,
        LOG_PAGE_SIZE,
      ),
    ]);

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
  const rangeLabel =
    filters.mode === "day"
      ? `${filters.date} (UTC)`
      : `${filters.from} → ${filters.to} (UTC)`;

  return (
    <main className="mx-auto w-full max-w-7xl px-4 pb-16 pt-6 sm:px-6 lg:px-8">
      <header>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-800"
        >
          <span aria-hidden="true">←</span> All uploads
        </Link>

        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight text-slate-900">
              {dataset.filename}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {formatDate(dataset.range_start)} → {formatDate(dataset.range_end)} ·{" "}
              {dataset.services.length} services · {formatNumber(dataset.clean_rows)}{" "}
              check points
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-500">
              UTC
            </span>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700">
              {formatPercent(coverage / 100, 2)} grid coverage
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-500">
              {formatNumber(dataset.duplicates_removed)} duplicates removed
            </span>
          </div>
        </div>
      </header>

      {overall.checks === 0 ? (
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No valid checks fall inside <strong>{rangeLabel}</strong>. Try a wider range
          or a different service.
        </div>
      ) : null}

      <div className="mt-6">
        <StatsPanel
          summary={
            <span>
              <strong className="font-semibold text-slate-700">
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

          <div className="grid lg:grid-cols-2">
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
            <StatusBreakdown statuses={statuses} total={readingCount} />
          </div>

          <IncidentList incidents={incidents} />
          <QualityPanel dataset={dataset} coverage={coverage} />
        </StatsPanel>
      </div>

      <LogsSection
        dataset={dataset}
        filters={filters}
        rows={logs.rows}
        total={logs.total}
        agents={agents}
      />

      <footer className="mt-8 border-t border-slate-200 pt-4 text-xs text-slate-500">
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

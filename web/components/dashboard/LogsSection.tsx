import { buildQuery, type ParsedDashboardFilters } from "@/lib/filters";
import { formatDate, formatNumber } from "@/lib/format";
import type { CheckRecord, Dataset } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LogFilters } from "./LogFilters";
import { LogsTable } from "./LogsTable";
import { ModeTabs } from "./ModeTabs";
import { PrefetchModes } from "./PrefetchModes";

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

  const dayHref = `${base}?${buildQuery(filters, {
    mode: "day",
    date: filters.date ?? filters.from ?? formatDateValue(filters.fromDate),
    page: 1,
  })}`;
  const rangeHref = `${base}?${buildQuery(filters, {
    mode: "range",
    from: filters.from ?? formatDate(dataset.range_start),
    to: filters.to ?? formatDate(dataset.range_end),
    page: 1,
  })}`;

  const filterKey = `${filters.mode}-${filters.date}-${filters.from}-${filters.to}-${filters.service}-${filters.result}-${filters.agent}`;

  return (
    <Card>
      <CardHeader className="border-b pb-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">Check logs</CardTitle>
            <CardDescription>
              {formatNumber(total)} matching readings · times are UTC · stats above use
              the date range and service filter only.
            </CardDescription>
          </div>
          <Badge variant="secondary">filtered</Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        <ModeTabs mode={filters.mode} dayHref={dayHref} rangeHref={rangeHref} />
        <PrefetchModes urls={[dayHref, rangeHref]} />
        <LogFilters
          key={filterKey}
          base={base}
          filters={filters}
          services={dataset.services}
          agents={agents}
        />
      </CardContent>

      <LogsTable
        key={filterKey}
        base={base}
        datasetId={dataset.id}
        from={filters.fromDate.toISOString()}
        to={filters.toDate.toISOString()}
        service={filters.service}
        result={filters.result}
        agent={filters.agent}
        filterQuery={buildQuery(filters, { page: 1 })}
        initialRows={rows}
        initialTotal={total}
        initialPage={filters.page}
      />
    </Card>
  );
}

function formatDateValue(value: Date): string {
  return value.toISOString().slice(0, 10);
}

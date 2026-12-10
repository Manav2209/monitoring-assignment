import { formatDate } from "./format";
import { MAX_PAGE } from "./constants";
import type {
  DashboardFilters,
  Dataset,
  DateMode,
  ResultFilter,
} from "./types";

export interface ParsedDashboardFilters extends DashboardFilters {
  fromDate: Date;
  toDate: Date; // exclusive
}

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const RESULT_FILTERS: ResultFilter[] = ["all", "success", "failure", "invalid"];

export function utcDayStart(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

export function addUtcDays(date: Date, days: number): Date {
  const copy = new Date(date.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

export function parseFilters(
  searchParams: Record<string, string | string[] | undefined>,
  dataset: Dataset,
): ParsedDashboardFilters {
  const datasetStart = formatDate(dataset.range_start);
  const datasetEnd = formatDate(dataset.range_end);

  const requestedMode = single(searchParams.mode);
  const mode: DateMode = requestedMode === "day" ? "day" : "range";

  const date = validDay(single(searchParams.date)) ?? datasetStart;
  const from = validDay(single(searchParams.from)) ?? datasetStart;
  const to = validDay(single(searchParams.to)) ?? datasetEnd;

  let fromDay = from;
  let toDay = to;
  let fromDate = utcDayStart(from);
  let toExclusive = addUtcDays(utcDayStart(to), 1);

  if (mode === "day") {
    fromDate = utcDayStart(date);
    toExclusive = addUtcDays(fromDate, 1);
  } else if (utcDayStart(from).getTime() > utcDayStart(to).getTime()) {
    fromDay = to;
    toDay = from;
    fromDate = utcDayStart(to);
    toExclusive = addUtcDays(utcDayStart(from), 1);
  }

  const requestedService = single(searchParams.service);
  const service =
    requestedService !== undefined &&
    dataset.services.some((entry) => entry.serviceId === requestedService)
      ? requestedService
      : null;

  const requestedResult = single(searchParams.result) as ResultFilter | undefined;
  const result =
    requestedResult !== undefined && RESULT_FILTERS.includes(requestedResult)
      ? requestedResult
      : "all";

  const pageNumber = Number.parseInt(single(searchParams.page) ?? "1", 10);

  return {
    mode,
    date: mode === "day" ? date : null,
    from: mode === "range" ? fromDay : null,
    to: mode === "range" ? toDay : null,
    service,
    result,
    agent: single(searchParams.agent) ?? null,
    page: Math.min(
      Math.max(1, Number.isFinite(pageNumber) ? pageNumber : 1),
      MAX_PAGE,
    ),
    fromDate,
    toDate: toExclusive,
  };
}

export function buildQuery(
  filters: DashboardFilters,
  overrides: Partial<DashboardFilters> = {},
): string {
  const merged: DashboardFilters = { ...filters, ...overrides };
  const params = new URLSearchParams();

  params.set("mode", merged.mode);

  if (merged.mode === "day") {
    if (merged.date) params.set("date", merged.date);
  } else {
    if (merged.from) params.set("from", merged.from);
    if (merged.to) params.set("to", merged.to);
  }

  if (merged.service) params.set("service", merged.service);
  if (merged.result !== "all") params.set("result", merged.result);
  if (merged.agent) params.set("agent", merged.agent);
  if (merged.page > 1) params.set("page", String(merged.page));

  return params.toString();
}

function validDay(value: string | undefined): string | null {
  if (value === undefined || !DAY_PATTERN.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : value;
}

function single(
  value: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

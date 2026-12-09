export interface ServiceRef {
  serviceId: string;
  serviceName: string;
}

export interface Dataset {
  id: string;
  filename: string;
  uploaded_at: string;
  range_start: string;
  range_end: string;
  raw_rows: number;
  clean_rows: number;
  duplicates_removed: number;
  rejected_rows: number;
  invalid_rows: number;
  missing_latency: number;
  negative_latency: number;
  normalized_timestamps: number;
  normalized_units: number;
  services: ServiceRef[];
}

export interface CheckRecord {
  id: number;
  service_id: string;
  service_name: string;
  checked_at: string;
  status_code: number;
  latency_ms: number | null;
  agent: string | null;
  region: string | null;
  is_failure: boolean;
  is_valid: boolean;
  flags: string[];
}

export interface OverallStats {
  checks: number;
  failures: number;
  invalid: number;
  p50: number | null;
  p95: number | null;
  p99: number | null;
  firstCheck: string | null;
  lastCheck: string | null;
}

export interface ServiceStats {
  serviceId: string;
  serviceName: string;
  checks: number;
  failures: number;
  invalid: number;
  p50: number | null;
  p95: number | null;
  p99: number | null;
}

export interface DailyCell {
  serviceId: string;
  day: string;
  checks: number;
  failures: number;
}

export interface StatusCount {
  statusCode: number;
  count: number;
}

export interface FailureRow {
  service_id: string;
  service_name: string;
  checked_at: string;
  status_code: number;
}

export interface Incident {
  serviceId: string;
  serviceName: string;
  start: string;
  end: string;
  failures: number;
  durationMinutes: number;
  statusCodes: number[];
}

export type ResultFilter = "all" | "success" | "failure" | "invalid";
export type DateMode = "day" | "range";

export interface DashboardFilters {
  mode: DateMode;
  date: string | null;
  from: string | null;
  to: string | null;
  service: string | null;
  result: ResultFilter;
  agent: string | null;
  page: number;
}

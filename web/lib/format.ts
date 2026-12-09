export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatPercent(value: number, digits = 3): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatMs(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  if (value >= 1_000) return `${(value / 1_000).toFixed(2)} s`;
  return `${Math.round(value)} ms`;
}

export function formatDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return `${new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(date)} UTC`;
}

export function formatDate(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toISOString().slice(0, 10);
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

export function availability(checks: number, failures: number): number {
  if (checks <= 0) return 1;
  return (checks - failures) / checks;
}

/** Illustrative credit tiers from a typical cloud SLA. */
export function creditTier(availabilityValue: number): number {
  if (availabilityValue >= 0.999) return 0;
  if (availabilityValue >= 0.99) return 10;
  if (availabilityValue >= 0.95) return 25;
  return 100;
}

export function availabilityTone(value: number): {
  text: string;
  bg: string;
  bar: string;
  label: string;
} {
  if (value >= 0.999) {
    return {
      text: "text-emerald-700",
      bg: "bg-emerald-50 border-emerald-200",
      bar: "bg-emerald-500",
      label: "Meeting 99.9%",
    };
  }
  if (value >= 0.99) {
    return {
      text: "text-amber-700",
      bg: "bg-amber-50 border-amber-200",
      bar: "bg-amber-500",
      label: "Below 99.9%",
    };
  }
  if (value >= 0.95) {
    return {
      text: "text-orange-700",
      bg: "bg-orange-50 border-orange-200",
      bar: "bg-orange-500",
      label: "Below 99%",
    };
  }
  return {
    text: "text-rose-700",
    bg: "bg-rose-50 border-rose-200",
    bar: "bg-rose-500",
    label: "Below 95%",
  };
}

export function statusTone(code: number, isValid: boolean): string {
  if (!isValid) return "bg-slate-100 text-slate-600 border-slate-200";
  if (code >= 500) return "bg-rose-50 text-rose-700 border-rose-200";
  if (code >= 400) return "bg-amber-50 text-amber-700 border-amber-200";
  if (code >= 300) return "bg-sky-50 text-sky-700 border-sky-200";
  return "bg-emerald-50 text-emerald-700 border-emerald-200";
}

export function flagLabel(flag: string): string {
  const labels: Record<string, string> = {
    invalid_status: "invalid status",
    missing_latency: "no latency",
    negative_latency: "negative latency",
    invalid_latency: "bad latency",
    invalid_latency_unit: "bad unit",
  };
  return labels[flag] ?? flag.replaceAll("_", " ");
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return count === 1 ? singular : (plural ?? `${singular}s`);
}

import { formatPercent } from "@/lib/format";
import type { DailyCell, ServiceRef } from "@/lib/types";

const TONES = [
  { label: "≥ 99.9%", className: "bg-emerald-500" },
  { label: "≥ 99.0%", className: "bg-amber-400" },
  { label: "≥ 95.0%", className: "bg-orange-500" },
  { label: "< 95.0%", className: "bg-rose-500" },
  { label: "no data", className: "bg-muted" },
];

function cellTone(cell: DailyCell | undefined): string {
  if (cell === undefined || cell.checks === 0) return "bg-muted";
  const value = (cell.checks - cell.failures) / cell.checks;
  if (value >= 0.999) return "bg-emerald-500";
  if (value >= 0.99) return "bg-amber-400";
  if (value >= 0.95) return "bg-orange-500";
  return "bg-rose-500";
}

export function AvailabilityHeatmap({
  days,
  services,
  cells,
}: {
  days: string[];
  services: ServiceRef[];
  cells: DailyCell[];
}) {
  const byKey = new Map(
    cells.map((cell) => [`${cell.serviceId}|${cell.day}`, cell]),
  );

  return (
    <div className="border-t px-6 py-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold tracking-tight">Daily availability</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            One cell per service per UTC day; hover for the exact figure.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          {TONES.map((tone) => (
            <span key={tone.label} className="inline-flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-[3px] ${tone.className}`} />
              {tone.label}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 overflow-x-auto pb-1">
        <div
          className="grid min-w-[680px] items-center gap-1"
          style={{
            gridTemplateColumns: `150px repeat(${Math.max(days.length, 1)}, minmax(18px, 1fr))`,
          }}
        >
          <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Service
          </div>
          {days.map((day) => (
            <div
              key={day}
              className="text-center text-[9px] tabular-nums text-muted-foreground"
              title={day}
            >
              {day.slice(8)}
            </div>
          ))}

          {services.map((service) => (
            <div key={service.serviceId} className="contents">
              <div
                className="truncate pr-2 text-xs font-medium text-muted-foreground"
                title={service.serviceId}
              >
                {service.serviceName}
              </div>
              {days.map((day) => {
                const cell = byKey.get(`${service.serviceId}|${day}`);
                const value =
                  cell === undefined || cell.checks === 0
                    ? null
                    : (cell.checks - cell.failures) / cell.checks;
                return (
                  <div
                    key={`${service.serviceId}-${day}`}
                    className={`h-6 w-full rounded-[4px] ring-1 ring-inset ring-background transition hover:ring-2 hover:ring-muted-foreground/40 ${cellTone(cell)}`}
                    title={
                      cell === undefined || value === null
                        ? `${service.serviceName} · ${day} · no data`
                        : `${service.serviceName} · ${day} · ${formatPercent(value)} (${cell.failures} failed of ${cell.checks})`
                    }
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <p className="mt-2 text-[11px] text-muted-foreground">
        {services.length} {services.length === 1 ? "service" : "services"} ·{" "}
        {days.length} {days.length === 1 ? "day" : "days"} · UTC
      </p>
    </div>
  );
}

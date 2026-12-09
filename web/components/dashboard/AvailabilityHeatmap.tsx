import { formatPercent } from "@/lib/format";
import type { DailyCell, ServiceRef } from "@/lib/types";

const TONES = [
  { label: "≥ 99.9%", className: "bg-emerald-500" },
  { label: "≥ 99.0%", className: "bg-amber-400" },
  { label: "≥ 95.0%", className: "bg-orange-500" },
  { label: "< 95.0%", className: "bg-rose-500" },
  { label: "no data", className: "bg-slate-200" },
];

function cellTone(cell: DailyCell | undefined): string {
  if (cell === undefined || cell.checks === 0) return "bg-slate-200";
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
    <div className="border-t border-slate-200 px-5 py-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Daily availability</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            One cell per service per UTC day; hover for the exact figure.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
          {TONES.map((tone) => (
            <span key={tone.label} className="inline-flex items-center gap-1.5">
              <span className={`h-3 w-3 rounded-sm ${tone.className}`} />
              {tone.label}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 overflow-x-auto pb-1">
        <div
          className="grid min-w-[640px] items-center gap-1"
          style={{
            gridTemplateColumns: `150px repeat(${Math.max(days.length, 1)}, minmax(18px, 1fr))`,
          }}
        >
          <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
            Service
          </div>
          {days.map((day) => (
            <div
              key={day}
              className="text-center text-[10px] tabular-nums text-slate-400"
              title={day}
            >
              {day.slice(8)}
            </div>
          ))}

          {services.map((service) => (
            <div key={service.serviceId} className="contents">
              <div className="truncate pr-2 text-xs text-slate-600" title={service.serviceId}>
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
                    className={`h-6 w-full rounded-sm ${cellTone(cell)}`}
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
    </div>
  );
}

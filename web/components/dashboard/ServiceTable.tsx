import {
  availability,
  availabilityTone,
  formatDuration,
  formatMs,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import type { Incident, ServiceStats } from "@/lib/types";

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
    <div className="border-t border-slate-200">
      <div className="flex items-center justify-between px-5 pt-5">
        <h3 className="text-sm font-semibold text-slate-900">Service availability</h3>
        <span className="text-xs text-slate-500">worst first</span>
      </div>

      <div className="overflow-x-auto px-2 pb-2">
        <table className="w-full min-w-[820px] border-collapse text-left text-sm">
          <thead>
            <tr className="text-[11px] uppercase tracking-wide text-slate-500">
              <th className="px-3 py-2 font-semibold">Service</th>
              <th className="px-3 py-2 font-semibold">Availability</th>
              <th className="px-3 py-2 text-right font-semibold">Checks</th>
              <th className="px-3 py-2 text-right font-semibold">Failures</th>
              <th className="px-3 py-2 text-right font-semibold">Downtime</th>
              <th className="px-3 py-2 text-right font-semibold">Incidents</th>
              <th className="px-3 py-2 text-right font-semibold">p95</th>
              <th className="px-3 py-2 text-right font-semibold">p99</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => {
              const tone = availabilityTone(row.availability);
              return (
                <tr key={row.serviceId} className="align-middle">
                  <td className="px-3 py-3">
                    <p className="font-medium text-slate-900">{row.serviceName}</p>
                    <p className="text-xs text-slate-500">{row.serviceId}</p>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-36 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${tone.bar}`}
                          style={{
                            width: `${Math.max(row.availability * 100, row.checks === 0 ? 0 : 2)}%`,
                          }}
                        />
                      </div>
                      <span className={`text-sm font-semibold tabular-nums ${tone.text}`}>
                        {row.checks === 0 ? "—" : formatPercent(row.availability)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">{tone.label}</p>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                    {formatNumber(row.checks)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                    {formatNumber(row.failures)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                    {formatDuration(row.downtime)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                    {row.incidentCount}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                    {formatMs(row.p95)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                    {formatMs(row.p99)}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-sm text-slate-500">
                  No checks match the current filters.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

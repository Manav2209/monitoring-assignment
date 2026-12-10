import type { FailureRow, Incident } from "./types";

const SLOT_MINUTES = 15;
const MERGE_GAP_MINUTES = 30;
const MIN_FAILURES = 2;

/**
 * Group failing checks into incidents.
 *
 * Background noise produces isolated single failures; a real outage produces a
 * sustained run. Failures separated by at most one missed 15-minute slot
 * (30 minutes) are treated as the same incident. A cluster must contain at
 * least two failed checks to count; isolated blips remain in the failure count
 * and are visible in the logs.
 */
export function clusterIncidents(rows: FailureRow[]): Incident[] {
  const byService = new Map<string, FailureRow[]>();

  for (const row of rows) {
    const list = byService.get(row.service_id);
    if (list === undefined) {
      byService.set(row.service_id, [row]);
    } else {
      list.push(row);
    }
  }

  const incidents: Incident[] = [];

  for (const [serviceId, failures] of byService) {
    failures.sort(
      (left, right) =>
        new Date(left.checked_at).getTime() - new Date(right.checked_at).getTime(),
    );

    let current: FailureRow[] = [];

    const flush = () => {
      if (current.length < MIN_FAILURES) {
        current = [];
        return;
      }
      const start = new Date(current[0]!.checked_at).getTime();
      const lastFailure = new Date(current[current.length - 1]!.checked_at).getTime();
      const end = lastFailure + SLOT_MINUTES * 60_000;

      incidents.push({
        serviceId,
        serviceName: current[0]!.service_name,
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
        failures: current.length,
        durationMinutes: Math.round((end - start) / 60_000),
        statusCodes: [...new Set(current.map((row) => row.status_code))].sort(
          (left, right) => left - right,
        ),
      });
      current = [];
    };

    for (const failure of failures) {
      if (current.length === 0) {
        current.push(failure);
        continue;
      }

      const previous = new Date(
        current[current.length - 1]!.checked_at,
      ).getTime();
      const next = new Date(failure.checked_at).getTime();
      const gapMinutes = (next - previous) / 60_000;

      if (gapMinutes > MERGE_GAP_MINUTES) {
        flush();
      }
      current.push(failure);
    }

    flush();
  }

  return incidents.sort(
    (left, right) => new Date(right.start).getTime() - new Date(left.start).getTime(),
  );
}

export function totalDowntimeMinutes(failures: number): number {
  return failures * SLOT_MINUTES;
}

import { formatPercent } from "@/lib/format";
import type { DailyCell } from "@/lib/types";

const WIDTH = 640;
const HEIGHT = 200;
const PADDING = { top: 18, right: 18, bottom: 26, left: 38 };
const MIN_Y = 95;
const MAX_Y = 100;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

interface Point {
  day: string;
  checks: number;
  failures: number;
  availability: number;
}

export function AvailabilityTrend({ cells }: { cells: DailyCell[] }) {
  const byDay = new Map<string, { checks: number; failures: number }>();
  for (const cell of cells) {
    const current = byDay.get(cell.day) ?? { checks: 0, failures: 0 };
    current.checks += cell.checks;
    current.failures += cell.failures;
    byDay.set(cell.day, current);
  }

  const points: Point[] = [...byDay.entries()]
    .map(([day, value]) => ({
      day,
      checks: value.checks,
      failures: value.failures,
      availability: value.checks === 0 ? 1 : (value.checks - value.failures) / value.checks,
    }))
    .sort((left, right) => left.day.localeCompare(right.day));

  if (points.length === 0) {
    return (
      <div className="border-t px-6 py-10 text-sm text-muted-foreground">
        No daily data in this window.
      </div>
    );
  }

  const totalChecks = points.reduce((sum, point) => sum + point.checks, 0);
  const totalFailures = points.reduce((sum, point) => sum + point.failures, 0);
  const average = totalChecks === 0 ? 1 : (totalChecks - totalFailures) / totalChecks;

  const plotWidth = WIDTH - PADDING.left - PADDING.right;
  const plotHeight = HEIGHT - PADDING.top - PADDING.bottom;
  const x = (index: number) =>
    points.length === 1
      ? PADDING.left + plotWidth / 2
      : PADDING.left + (index / (points.length - 1)) * plotWidth;
  const y = (value: number) =>
    PADDING.top +
    ((MAX_Y - Math.min(MAX_Y, Math.max(MIN_Y, value * 100))) / (MAX_Y - MIN_Y)) *
      plotHeight;

  const line = points
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(point.availability).toFixed(1)}`,
    )
    .join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)},${HEIGHT - PADDING.bottom} L${x(0).toFixed(1)},${HEIGHT - PADDING.bottom} Z`;

  const gridValues = [95, 97, 99, 100];
  const labelIndexes = [
    0,
    Math.floor((points.length - 1) / 3),
    Math.floor(((points.length - 1) * 2) / 3),
    points.length - 1,
  ].filter((value, index, all) => all.indexOf(value) === index);

  return (
    <div className="px-6 py-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold tracking-tight">Availability trend</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Overall daily availability across the selected services.
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#2563eb]" />
            daily
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-px w-4 border-t border-dashed border-[#e11d48]" />
            99.9% target
          </span>
        </div>
      </div>

      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-2xl font-semibold tabular-nums">
          {formatPercent(average)}
        </span>
        <span className="text-xs text-muted-foreground">
          window average · {points.length} {points.length === 1 ? "day" : "days"}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label="Daily availability trend"
        className="mt-3 h-44 w-full"
      >
        <defs>
          <linearGradient id="availability-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {gridValues.map((value) => (
          <g key={value}>
            <line
              x1={PADDING.left}
              x2={WIDTH - PADDING.right}
              y1={y(value / 100)}
              y2={y(value / 100)}
              stroke="#e2e8f0"
              strokeWidth="1"
            />
            <text
              x={PADDING.left - 6}
              y={y(value / 100) + 3}
              textAnchor="end"
              fontSize="9"
              fill="#94a3b8"
            >
              {value}%
            </text>
          </g>
        ))}

        <line
          x1={PADDING.left}
          x2={WIDTH - PADDING.right}
          y1={y(0.999)}
          y2={y(0.999)}
          stroke="#e11d48"
          strokeWidth="1"
          strokeDasharray="4 4"
        />

        <path d={area} fill="url(#availability-fill)" />
        <path
          d={line}
          fill="none"
          stroke="#2563eb"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {points.map((point, index) => (
          <circle
            key={point.day}
            cx={x(index)}
            cy={y(point.availability)}
            r={2.5}
            fill="#ffffff"
            stroke="#2563eb"
            strokeWidth="2"
          >
            <title>
              {`${point.day} · ${formatPercent(point.availability)} (${point.failures} failed of ${point.checks})`}
            </title>
          </circle>
        ))}

        {labelIndexes.map((index) => {
          const point = points[index];
          if (point === undefined) return null;
          return (
            <text
              key={point.day}
              x={x(index)}
              y={HEIGHT - 8}
              textAnchor={index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}
              fontSize="9"
              fill="#94a3b8"
            >
              {`${point.day.slice(8)} ${MONTHS[Number(point.day.slice(5, 7)) - 1] ?? ""}`}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

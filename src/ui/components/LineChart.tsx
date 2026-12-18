import { axisDate, mediumDate } from '../../lib/format';
import { clean } from '../../lib/numbers';
import { niceTicks } from '../../lib/ticks';

export interface Point {
  t: number;
  v: number;
}

const WIDTH = 340;
const PAD = { left: 40, right: 10, top: 24, bottom: 24 } as const;
/** Above this many points the dots are dropped and only the line is drawn. */
const MAX_DOTS = 60;

/** A simple line chart of values over time, with round axis values and the unit on the axis. */
export function LineChart({
  points,
  unit,
  height = 170,
  title,
}: {
  points: readonly Point[];
  unit: string;
  height?: number;
  title: string;
}) {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return null;
  if (points.length === 1) {
    // One dot on an empty grid says little; say it in words until there's a line to draw.
    return <p class="chart-single muted small">One entry so far, on {mediumDate(first.t)}. The chart starts with the next.</p>;
  }
  const ts = points.map((p) => p.t);
  const vs = points.map((p) => p.v);
  const t0 = Math.min(...ts);
  const t1 = Math.max(...ts);
  const ticks = niceTicks(Math.max(0, Math.min(...vs)), Math.max(...vs));
  const v0 = ticks[0] ?? 0;
  const v1 = ticks.at(-1) ?? 1;
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom;
  const x = (t: number) => PAD.left + (t1 === t0 ? plotW / 2 : ((t - t0) / (t1 - t0)) * plotW);
  const y = (v: number) => PAD.top + (1 - (v - v0) / (v1 - v0 || 1)) * plotH;
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');

  return (
    <svg
      class="chart"
      viewBox={`0 0 ${WIDTH} ${height}`}
      role="img"
      aria-label={`${title}: ${points.length} entries, from ${clean(first.v)} to ${clean(last.v)} ${unit}`}
    >
      {ticks.map((v) => (
        <g key={v}>
          <line class="chart-grid" x1={PAD.left} x2={WIDTH - PAD.right} y1={y(v)} y2={y(v)} />
          <text x={PAD.left - 6} y={y(v) + 4} text-anchor="end">
            {clean(v)}
          </text>
        </g>
      ))}
      <text x={PAD.left - 6} y={12} text-anchor="end" class="chart-unit">
        {unit}
      </text>
      <path class="chart-line" d={d} />
      {points.length <= MAX_DOTS &&
        points.map((p) => <circle key={`${p.t}-${p.v}`} class="chart-dot" cx={x(p.t)} cy={y(p.v)} r="3" />)}
      <text x={PAD.left} y={height - 6}>
        {axisDate(t0)}
      </text>
      {t1 !== t0 && (
        <text x={WIDTH - PAD.right} y={height - 6} text-anchor="end">
          {axisDate(t1)}
        </text>
      )}
    </svg>
  );
}

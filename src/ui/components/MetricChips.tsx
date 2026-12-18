import { METRICS, type Metric } from '../../domain/stats';

/** Chip labels, and the chart and tile wording for each progress metric. */
export const METRIC_LABEL: Record<Metric, string> = {
  weight: 'Weight',
  oneRepMax: 'Est. 1RM',
  volume: 'Volume',
  reps: 'Total reps',
};

/** Chart headings: what the line shows. */
export const METRIC_TITLE: Record<Metric, string> = {
  weight: 'Work weight',
  oneRepMax: 'Estimated 1-rep max',
  volume: 'Volume per workout',
  reps: 'Reps per workout',
};

/** Which number a lift's progress chart shows: a row of chips that scrolls sideways if it must. */
export function MetricChips({ value, onChange }: { value: Metric; onChange: (m: Metric) => void }) {
  return (
    <div class="metric-chips" role="group" aria-label="Chart shows">
      {METRICS.map((m) => (
        <button type="button" key={m} aria-pressed={m === value} onClick={() => onChange(m)}>
          <span class="metric-chip">{METRIC_LABEL[m]}</span>
        </button>
      ))}
    </div>
  );
}

import type { Metric } from '../../domain/stats';
import { displayNumber } from '../../lib/format';
import { clean } from '../../lib/numbers';

/** The unit a metric is charted in. */
export const metricUnit = (metric: Metric, weightUnit: string): string => (metric === 'reps' ? 'reps' : weightUnit);

/**
 * A metric's number: weights in quarter steps, the 1RM estimate to one decimal (it's only an
 * estimate), volume and reps whole and grouped (12,450).
 */
export function metricNumber(value: number, metric: Metric): string {
  if (metric === 'volume' || metric === 'reps') return Math.round(value).toLocaleString();
  if (metric === 'oneRepMax') return clean(Math.round(value * 10) / 10);
  return displayNumber(value);
}

/** A metric value for a stat tile: the number large, the unit small. */
export function StatMetric({ value, metric, unit, signed }: { value: number; metric: Metric; unit: string; signed?: boolean }) {
  return (
    <>
      {signed && value > 0 ? '+' : ''}
      {metricNumber(value, metric)}
      <small>{metricUnit(metric, unit)}</small>
    </>
  );
}

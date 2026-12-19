import { useState } from 'preact/hooks';
import { useStore } from '../../../app/context';
import { isSuccess } from '../../../domain/progression';
import { type Metric, metricSeries } from '../../../domain/stats';
import type { Lift } from '../../../domain/types';
import { DEFAULT_RANGE, type Range, rangeStart } from '../../../lib/dates';
import { LineChart } from '../../components/LineChart';
import { Card, Footnote, Stat, Stats } from '../../components/layout';
import { METRIC_TITLE, MetricChips } from '../../components/MetricChips';
import { metricUnit, StatMetric } from '../../components/metricFormat';
import { RangePicker } from '../../components/RangePicker';

/** Tile wording per metric: the second tile, the change, and the best workout. */
const TILES: Record<Metric, { change: string; best: string }> = {
  weight: { change: 'Weight change', best: 'Heaviest' },
  oneRepMax: { change: '1RM change', best: 'Best estimated 1RM' },
  volume: { change: 'Volume change', best: 'Best workout' },
  reps: { change: 'Reps change', best: 'Most in a workout' },
};

const FOOTNOTE: Record<Metric, string> = {
  weight: "The work weight you set for each workout. Lighter back-off sets don't move this line.",
  oneRepMax: "The 1-rep max is an estimate from your best set (Epley formula). It's a guide, not a target to test.",
  volume: 'Volume is weight × reps over every logged set, each at the weight you lifted it.',
  reps: 'Every rep you logged for this lift in each workout.',
};

export function ProgressTab({ lift }: { lift: Lift }) {
  const store = useStore();
  const unit = store.unit;
  const [range, setRange] = useState<Range>(DEFAULT_RANGE);
  const [metric, setMetric] = useState<Metric>('weight');
  const from = rangeStart(range, store.now());
  const entries = store.entries(lift.id).filter((e) => e.date >= from);
  const points = metricSeries(entries, metric);
  const first = points[0];
  const last = points.at(-1);
  const values = points.map((p) => p.v);
  const best = Math.max(0, ...values);
  const sum = values.reduce((a, v) => a + v, 0);
  const workouts = points.length;
  const successes = new Set(entries.filter((e) => isSuccess(e.entry)).map((e) => e.sessionId)).size;
  const chartUnit = metricUnit(metric, unit);

  return (
    <>
      <MetricChips value={metric} onChange={setMetric} />
      <Card>
        <div class="chart-head">
          <h2 class="card-heading grow">{METRIC_TITLE[metric]}</h2>
          <RangePicker compact value={range} onChange={setRange} />
        </div>
        {first && last ? (
          <LineChart
            points={points}
            unit={chartUnit}
            wholeNumbers={metric === 'reps'}
            title={`${lift.name} ${METRIC_TITLE[metric].toLowerCase()}`}
          />
        ) : (
          <p class="muted small chart-empty">No workouts with {lift.name} in this range yet.</p>
        )}
      </Card>
      {first && last && (
        <>
          <Stats>
            <Stat label="Workouts" value={workouts} />
            {metric === 'weight' ? (
              <Stat
                label="All reps completed"
                value={
                  <>
                    {successes}
                    <small>of {workouts}</small>
                  </>
                }
              />
            ) : metric === 'oneRepMax' ? (
              <Stat label="Latest estimate" value={<StatMetric value={last.v} metric={metric} unit={unit} />} />
            ) : (
              <Stat
                label={metric === 'volume' ? 'Total volume' : 'Total reps'}
                value={<StatMetric value={sum} metric={metric} unit={unit} />}
              />
            )}
            <Stat
              label={TILES[metric].change}
              value={<StatMetric value={last.v - first.v} metric={metric} unit={unit} signed />}
            />
            <Stat label={TILES[metric].best} value={<StatMetric value={best} metric={metric} unit={unit} />} />
          </Stats>
          <Footnote>{FOOTNOTE[metric]}</Footnote>
        </>
      )}
    </>
  );
}

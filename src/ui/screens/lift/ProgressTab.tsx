import { useState } from 'preact/hooks';
import { useStore } from '../../../app/context';
import { bestSetReps, isSuccess } from '../../../domain/progression';
import { estimatedOneRepMax } from '../../../domain/stats';
import type { Lift } from '../../../domain/types';
import { DEFAULT_RANGE, type Range, rangeStart } from '../../../lib/dates';
import { LineChart } from '../../components/LineChart';
import { Card, Footnote, Stat, Stats, StatWeight } from '../../components/layout';
import { RangePicker } from '../../components/RangePicker';

export function ProgressTab({ lift }: { lift: Lift }) {
  const store = useStore();
  const unit = store.unit;
  const [range, setRange] = useState<Range>(DEFAULT_RANGE);
  const from = rangeStart(range, store.now());
  const entries = store.entries(lift.id).filter((e) => e.date >= from);
  const points = entries.map((e) => ({ t: e.date, v: e.entry.weight }));
  const first = points[0];
  const last = points.at(-1);
  const best = Math.max(0, ...entries.map((e) => estimatedOneRepMax(e.entry.weight, bestSetReps(e.entry))));
  const successes = entries.filter((e) => isSuccess(e.entry)).length;

  return (
    <>
      <Card>
        <div class="chart-head">
          <h2 class="card-heading grow">Work weight</h2>
          <RangePicker compact value={range} onChange={setRange} />
        </div>
        {first && last ? (
          <LineChart points={points} unit={unit} title={`${lift.name} work weight`} />
        ) : (
          <p class="muted small chart-empty">No workouts with {lift.name} in this range yet.</p>
        )}
      </Card>
      {first && last && (
        <>
          <Stats>
            <Stat label="Workouts" value={entries.length} />
            <Stat
              label="All reps completed"
              value={
                <>
                  {successes}
                  <small>of {entries.length}</small>
                </>
              }
            />
            <Stat label="Weight change" value={<StatWeight value={last.v - first.v} unit={unit} signed />} />
            {best > 0 && (
              <Stat label="Estimated 1-rep max" value={<StatWeight value={Math.round(best * 10) / 10} unit={unit} />} />
            )}
          </Stats>
          <Footnote>
            The 1-rep max is an estimate from your best set (Epley formula). It's a guide, not a target to test.
          </Footnote>
        </>
      )}
    </>
  );
}

import { useState } from 'preact/hooks';
import { useStore } from '../../../app/context';
import { bestSetReps, isSuccess } from '../../../domain/progression';
import { estimatedOneRepMax } from '../../../domain/stats';
import type { Lift } from '../../../domain/types';
import { DEFAULT_RANGE, type Range, rangeStart } from '../../../lib/dates';
import { formatWeight } from '../../../lib/format';
import { LineChart } from '../../components/LineChart';
import { Card, Empty, Footnote, InfoRow } from '../../components/layout';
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
      <RangePicker value={range} onChange={setRange} />
      {!first || !last ? (
        <Empty>No workouts with {lift.name} in this range yet.</Empty>
      ) : (
        <>
          <Card>
            <LineChart points={points} unit={unit} title={`${lift.name} work weight`} />
          </Card>
          <div class="list">
            <InfoRow label="Workouts" value={entries.length} />
            <InfoRow label="All reps completed" value={`${successes} of ${entries.length}`} />
            <InfoRow label="Weight change" value={formatWeight(last.v - first.v, unit)} />
            {best > 0 && <InfoRow label="Estimated 1-rep max" value={formatWeight(Math.round(best * 10) / 10, unit)} />}
          </div>
          <Footnote>
            The 1-rep max is an estimate from your best set (Epley formula). It's a guide, not a target to test.
          </Footnote>
        </>
      )}
    </>
  );
}

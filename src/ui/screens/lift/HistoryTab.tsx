import { Fragment } from 'preact';
import { useStore } from '../../../app/context';
import { bestSetReps, isSuccess } from '../../../domain/progression';
import { estimatedOneRepMax } from '../../../domain/stats';
import type { Lift } from '../../../domain/types';
import { compactDate, displayNumber } from '../../../lib/format';
import { clean } from '../../../lib/numbers';
import { Card, Empty } from '../../components/layout';

export function HistoryTab({ lift }: { lift: Lift }) {
  const store = useStore();
  const now = store.now();
  const entries = store.entries(lift.id).reverse();
  if (entries.length === 0) return <Empty>No workouts with {lift.name} yet.</Empty>;
  return (
    <Card>
      <table class="table">
        <thead>
          <tr>
            <th>Date</th>
            <th class="r">Weight ({store.unit})</th>
            <th>Reps</th>
            <th class="r">Est. 1RM</th>
          </tr>
        </thead>
        <tbody>
          {entries.map(({ date, entry }) => {
            const best = bestSetReps(entry);
            const ok = isSuccess(entry);
            return (
              <tr key={entry.id}>
                <td>{compactDate(date, now)}</td>
                <td class="r">{displayNumber(entry.weight)}</td>
                <td class="reps">
                  {entry.sets.map((r, i) => (
                    <Fragment key={i}>
                      {i > 0 && ' '}
                      <span class={r === null || r < entry.targetReps ? 'bad' : undefined}>{r ?? 'x'}</span>
                    </Fragment>
                  ))}
                  <span class="sr-only">{ok ? ', all reps' : ', missed reps'}</span>
                </td>
                <td class="r muted">{best > 0 ? clean(Math.round(estimatedOneRepMax(entry.weight, best))) : '–'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

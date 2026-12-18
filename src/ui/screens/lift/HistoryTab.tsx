import { Fragment } from 'preact';
import { useMemo } from 'preact/hooks';
import { useStore } from '../../../app/context';
import { isSuccess } from '../../../domain/progression';
import { bestOneRepMax, personalRecords } from '../../../domain/stats';
import type { Lift } from '../../../domain/types';
import { compactDate, displayNumber } from '../../../lib/format';
import { clean } from '../../../lib/numbers';
import { Card, Empty } from '../../components/layout';

export function HistoryTab({ lift }: { lift: Lift }) {
  const store = useStore();
  const now = store.now();
  const entries = store.entries(lift.id).reverse();
  const history = store.data.history;
  const records = useMemo(() => personalRecords(history), [history]);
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
          {entries.map(({ date, sessionId, entry }) => {
            const best = bestOneRepMax(entry);
            const ok = isSuccess(entry);
            const pr = records.get(sessionId)?.some((r) => r.liftId === lift.id) ?? false;
            return (
              <tr key={entry.id}>
                <td>
                  {compactDate(date, now)}
                  {pr && (
                    <span class="pr-star" role="img" aria-label="Personal record">
                      ★
                    </span>
                  )}
                </td>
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
                <td class="r muted">{best > 0 ? clean(Math.round(best)) : '–'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

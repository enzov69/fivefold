/** Ready-made data for browser tests. */

import { defaultData } from '../src/domain/defaults';
import type { AppData, Session } from '../src/domain/types';

const DAY = 86_400_000;

/** Default program with `count` finished A/B workouts, the last one `lastDaysAgo` days ago. */
export function withHistory(count: number, lastDaysAgo = 2): AppData {
  const d = defaultData('kg');
  const now = Date.now();
  for (let i = 0; i < count; i++) {
    const workout = d.program.workouts[i % 2];
    if (!workout) continue;
    const startedAt = now - (lastDaysAgo + (count - 1 - i) * 2) * DAY;
    const session: Session = {
      id: `s${i}`,
      workoutId: workout.id,
      workoutName: `Workout ${workout.name}`,
      startedAt,
      finishedAt: startedAt + 3_600_000,
      lifts: workout.liftIds.map((liftId, j) => ({
        id: `s${i}e${j}`,
        liftId,
        name: d.lifts.find((l) => l.id === liftId)?.name ?? '',
        weight: 20 + i * 2.5,
        targetReps: 5,
        sets: [5, 5, 5, 5, 5],
        warmupsDone: [],
      })),
      note: i === count - 1 ? 'Felt strong' : '',
      rest: null,
      outcome: null,
    };
    d.history.push(session);
  }
  d.program.nextIndex = count % 2;
  d.bodyWeights.push({ id: 'bw1', date: now - 10 * DAY, weight: 80 });
  return d;
}

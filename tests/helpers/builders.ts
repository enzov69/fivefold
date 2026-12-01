/** Small builders for test data. Each returns fresh objects; override any field. */

import { defaultData, makeLift } from '../../src/domain/defaults';
import type { AppData, Lift, Session, SessionLift, WeightUnit } from '../../src/domain/types';
import { UNITS } from '../../src/domain/units';

export const KG_PLATES = UNITS.kg.defaultPlates;
export const LB_PLATES = UNITS.lb.defaultPlates;

export const DAY = 86_400_000;
/** A fixed "now" for tests: Thu 26 Nov 2026, 09:00 local time. */
export const NOW = new Date(2026, 10, 26, 9).getTime();

export function aLift(overrides: Partial<Lift> = {}): Lift {
  return makeLift({ name: 'Squat', weight: 60, increment: 2.5, barWeight: 20, ...overrides });
}

export function anEntry(sets: (number | null)[], overrides: Partial<SessionLift> = {}): SessionLift {
  return { id: 'e1', liftId: 'l1', name: 'Squat', weight: 60, targetReps: 5, sets, warmupsDone: [], ...overrides };
}

export function aSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 's1',
    workoutId: 'w1',
    workoutName: 'Workout A',
    startedAt: NOW - 3 * DAY,
    finishedAt: NOW - 3 * DAY + 3_600_000,
    lifts: [],
    note: '',
    rest: null,
    outcome: null,
    ...overrides,
  };
}

/** Default data plus one finished workout and one body weight entry. */
export function sampleData(unit: WeightUnit = 'kg'): AppData {
  const d = defaultData(unit);
  const squat = d.lifts[0];
  const workout = d.program.workouts[0];
  if (!squat || !workout) throw new Error('default data changed');
  d.history.push(
    aSession({
      workoutId: workout.id,
      startedAt: Date.UTC(2026, 10, 20, 8),
      finishedAt: Date.UTC(2026, 10, 20, 9),
      lifts: [anEntry([5, 5, 5, 4, null], { liftId: squat.id })],
      note: 'Felt good, "heavy"',
      outcome: [{ liftId: squat.id, name: 'Squat', outcome: { kind: 'missed', weight: 60, streak: 1, limit: 3 } }],
    }),
  );
  d.bodyWeights.push({ id: 'b1', date: Date.UTC(2026, 10, 20), weight: 74.6 });
  return d;
}

/** A JSON round trip, as an exported file or stored copy would see it. */
export const roundTrip = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

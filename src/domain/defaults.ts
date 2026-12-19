/** Starting data for a new lifter, and constructors for new records. */

import { CUES } from '../content/coaching';
import type { AppData, Lift, Settings, WeightUnit, WorkoutTemplate } from './types';
import { CURRENT_SCHEMA } from './types';
import { UNITS } from './units';

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

type LiftBasics = Pick<Lift, 'name' | 'weight' | 'increment' | 'barWeight'>;

export function makeLift(fields: LiftBasics & Partial<Lift>): Lift {
  return {
    id: newId(),
    sets: 5,
    reps: 5,
    incrementEvery: 1,
    deloadAfter: 3,
    deloadPercent: 10,
    warmupStyle: 'emptyBar',
    cues: [...(CUES[fields.name] ?? [])],
    successStreak: 0,
    failStreak: 0,
    deloads: 0,
    ...fields,
  };
}

/** The classic program: squat every workout, the rest alternating. Light starts to practise form. */
function defaultLifts(unit: WeightUnit): Lift[] {
  const u = UNITS[unit];
  const bar = u.defaultBar;
  const small = { increment: u.smallIncrement, barWeight: bar };
  return [
    makeLift({ name: 'Squat', weight: bar, ...small }),
    makeLift({ name: 'Bench Press', weight: bar, ...small }),
    makeLift({ name: 'Barbell Row', weight: u.starts.row, ...small, warmupStyle: 'fromFloor' }),
    makeLift({ name: 'Overhead Press', weight: bar, ...small }),
    makeLift({
      name: 'Deadlift',
      weight: u.starts.deadlift,
      sets: 1,
      increment: u.largeIncrement,
      barWeight: bar,
      warmupStyle: 'fromFloor',
    }),
  ];
}

function defaultSettings(unit: WeightUnit): Settings {
  return {
    unit,
    restSuccess: 180,
    restFail: 300,
    restWarmup: 90,
    restReminder: 60,
    warmupsEnabled: true,
    keepScreenOn: true,
    sounds: true,
    plates: [...UNITS[unit].defaultPlates],
    lastExportAt: null,
  };
}

export const DEFAULT_PROGRAM_NAME = 'Fivefold 5×5';

export function defaultData(unit: WeightUnit = 'kg'): AppData {
  const lifts = defaultLifts(unit);
  const ids = (...names: string[]) =>
    names.map((n) => lifts.find((l) => l.name === n)?.id).filter((id): id is string => id !== undefined);
  return {
    schemaVersion: CURRENT_SCHEMA,
    settings: defaultSettings(unit),
    lifts,
    program: {
      name: DEFAULT_PROGRAM_NAME,
      workouts: [
        { id: newId(), name: 'A', liftIds: ids('Squat', 'Bench Press', 'Barbell Row') },
        { id: newId(), name: 'B', liftIds: ids('Squat', 'Overhead Press', 'Deadlift') },
      ],
      trainingDays: [1, 3, 5],
      nextIndex: 0,
    },
    history: [],
    active: null,
    bodyWeights: [],
    breakPromptHandledFor: null,
    savedAt: 0,
  };
}

export const workoutTitle = (w: Pick<WorkoutTemplate, 'name'>): string => `Workout ${w.name}`;

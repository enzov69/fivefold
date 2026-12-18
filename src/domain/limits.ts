/**
 * Every bound on stored values, in one place. The UI, the store's actions and the
 * validator all read from here, so the app can never save something it won't load.
 */
export const LIMITS = {
  nameLength: 80,
  workoutNameLength: 20,
  textLength: 2000,
  cueLength: 300,
  cues: 20,
  sets: { min: 1, max: 10 },
  reps: { min: 1, max: 20 },
  /** Reps logged for one set (can exceed the target). */
  loggedReps: { min: 0, max: 100 },
  /** How many reps over the target the reps picker offers. */
  extraReps: 5,
  incrementEvery: { min: 1, max: 10 },
  deloadAfter: { min: 0, max: 10 },
  deloadPercent: { min: 5, max: 50 },
  /** Any weight, bar or increment, in either unit. */
  weight: { min: 0, max: 5000 },
  bodyWeight: { min: 1, max: 5000 },
  plate: { min: 0.1, max: 100 },
  plateSizes: 20,
  restSeconds: { min: 0, max: 3600 },
  /** How early the "get ready" beep can play, in seconds (0 = off). */
  restReminder: { min: 0, max: 600 },
  workouts: 26,
  liftsPerWorkout: 20,
  lifts: 200,
  /** A sanity bound on stored timestamps (year ~33658). */
  time: 1e15,
  listItems: 20_000,
  importBytes: 20_000_000,
} as const;

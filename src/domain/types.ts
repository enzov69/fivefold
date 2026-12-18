/**
 * The shape of everything Fivefold stores. Plain data only (no classes), so it can be
 * cloned, saved to IndexedDB and exported as JSON without conversion.
 */

export type WeightUnit = 'kg' | 'lb';
export type WarmupStyle = 'emptyBar' | 'fromFloor' | 'none';

export interface Lift {
  id: string;
  name: string;
  /** Working weight for the next workout. */
  weight: number;
  sets: number;
  reps: number;
  /** Added after a successful workout (or after `incrementEvery` of them). */
  increment: number;
  incrementEvery: number;
  /** Misses in a row before the weight drops. 0 = never. */
  deloadAfter: number;
  /** Percent to drop on a deload, e.g. 10. */
  deloadPercent: number;
  barWeight: number;
  warmupStyle: WarmupStyle;
  /** Form cues. Empty = use the built-in cues for this exercise, if any. */
  cues: string[];
  successStreak: number;
  failStreak: number;
  deloads: number;
  /** Rest after a full set, in seconds, for this exercise only. Absent = the Settings default. */
  restSuccess?: number;
  /** Rest after a missed set, in seconds, for this exercise only. Absent = the Settings default. */
  restFail?: number;
}

export interface WorkoutTemplate {
  id: string;
  /** Short name, e.g. "A". */
  name: string;
  liftIds: string[];
}

export interface Program {
  name: string;
  workouts: WorkoutTemplate[];
  /** Weekdays: 0 = Sunday … 6 = Saturday. */
  trainingDays: number[];
  nextIndex: number;
  /**
   * The day the next workout was moved to (local midnight, ms). Absent = the next training day.
   * Cleared when a workout is finished.
   */
  nextDate?: number;
}

export interface SessionLift {
  id: string;
  liftId: string;
  name: string;
  weight: number;
  targetReps: number;
  /** Reps per set; null = not logged yet. */
  sets: (number | null)[];
  /**
   * Weight of each set when it differs from `weight` (e.g. a lighter back-off set);
   * null or missing = the work weight. Absent when every set is at the work weight.
   */
  setWeights?: (number | null)[];
  /** Indices of warmup sets ticked off. */
  warmupsDone: number[];
  /** Skipped for this workout: no progression, the weight stays. Absent = not skipped. */
  skipped?: boolean;
}

/** Why a rest started; decides its length. */
export type RestKind = 'work' | 'miss' | 'warmup';

export interface RestState {
  kind: RestKind;
  startedAt: number;
  /** Seconds. */
  duration: number;
}

/** What one workout did to one lift's weight. Numbers are in the data's current unit. */
export type Outcome =
  | { kind: 'increased'; from: number; to: number }
  | { kind: 'held'; weight: number; remaining: number }
  | { kind: 'missed'; weight: number; streak: number; limit: number }
  | { kind: 'deloaded'; from: number; to: number; after: number; deloads: number; increment: number; step: number }
  | { kind: 'skipped' }
  /** Free text kept from older versions of the app. */
  | { kind: 'note'; text: string };

export interface LiftOutcome {
  liftId: string;
  name: string;
  outcome: Outcome;
}

export interface Session {
  id: string;
  workoutId: string;
  workoutName: string;
  startedAt: number;
  finishedAt: number | null;
  lifts: SessionLift[];
  note: string;
  rest: RestState | null;
  outcome: LiftOutcome[] | null;
  /** When a set was last logged. Missing in data from before format 3. */
  lastSetAt?: number;
}

export interface BodyWeightEntry {
  id: string;
  date: number;
  weight: number;
}

export interface Settings {
  unit: WeightUnit;
  /** Rest lengths in seconds. */
  restSuccess: number;
  restFail: number;
  restWarmup: number;
  /** Seconds before the end of a rest that the "get ready" beep plays; 0 = no early beep. */
  restReminder: number;
  warmupsEnabled: boolean;
  keepScreenOn: boolean;
  sounds: boolean;
  /** Plate sizes available, largest first. */
  plates: number[];
  lastExportAt: number | null;
}

export interface AppData {
  schemaVersion: number;
  settings: Settings;
  lifts: Lift[];
  program: Program;
  /** Finished workouts, oldest first. */
  history: Session[];
  active: Session | null;
  bodyWeights: BodyWeightEntry[];
  /** The last workout before a break whose "welcome back" prompt was handled. */
  breakPromptHandledFor: string | null;
  /**
   * false on a new install until first-run setup is finished or skipped. Absent in data from
   * before setup existed, which counts as done: people with data never see setup.
   */
  setupDone?: boolean;
  /** When this copy was saved; used to pick the newer of the two stored copies. */
  savedAt: number;
}

/**
 * Version of the stored format. Bump it when the shape changes and teach `validateData`
 * to read the older shape.
 * 1 → 2: rest `label` became `kind`; workout results became structured outcomes.
 * 2 → 3: optional per-set weights (`SessionLift.setWeights`) and `Session.lastSetAt`.
 *        Both are optional, so older data reads unchanged.
 * Still 3, with more optional fields: per-exercise rest (`Lift.restSuccess`/`restFail`),
 * skipped exercises (`SessionLift.skipped`) and `Settings.restReminder` (absent = 60 s).
 * Older data reads unchanged, so no bump was needed.
 * Still 3: optional `AppData.setupDone` and `Program.nextDate` read unchanged when absent.
 */
export const CURRENT_SCHEMA = 3;

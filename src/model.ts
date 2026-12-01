// Data types, defaults and strict validation for everything Fivefold stores.

export type WeightUnit = 'kg' | 'lb';
export type WarmupStyle = 'emptyBar' | 'fromFloor' | 'none';

export interface UnitInfo {
  defaultBar: number;
  defaultPlates: number[];
  smallIncrement: number;
  largeIncrement: number;
  /** Smallest jump between two warmup sets. */
  minimumJump: number;
  /** Largest jump between warmup sets before another set is added. */
  maximumJump: number;
  /** First warmup weight for lifts that start from the floor. */
  floorStart: number;
}

export const UNITS: Record<WeightUnit, UnitInfo> = {
  kg: {
    defaultBar: 20,
    defaultPlates: [25, 20, 15, 10, 5, 2.5, 1.25],
    smallIncrement: 2.5,
    largeIncrement: 5,
    minimumJump: 5,
    maximumJump: 20,
    floorStart: 40,
  },
  lb: {
    defaultBar: 45,
    defaultPlates: [45, 35, 25, 10, 5, 2.5],
    smallIncrement: 5,
    largeIncrement: 10,
    minimumJump: 10,
    maximumJump: 45,
    floorStart: 95,
  },
};

export const POUNDS_PER_KG = 2.20462;

export const WARMUP_LABELS: Record<WarmupStyle, string> = {
  emptyBar: 'Start with the empty bar',
  fromFloor: 'Start at floor height',
  none: 'No warmup',
};

export interface Lift {
  id: string;
  name: string;
  weight: number;
  sets: number;
  reps: number;
  /** Added after a successful session (or after `incrementEvery` successes). */
  increment: number;
  incrementEvery: number;
  /** Misses in a row before the weight drops. 0 = never. */
  deloadAfter: number;
  /** Percent to drop on deload, e.g. 10. */
  deloadPercent: number;
  barWeight: number;
  warmupStyle: WarmupStyle;
  cues: string[];
  successStreak: number;
  failStreak: number;
  deloads: number;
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
  /** Weekdays: 0 = Sunday ... 6 = Saturday. */
  trainingDays: number[];
  nextIndex: number;
}

export interface SessionLift {
  id: string;
  liftId: string;
  name: string;
  weight: number;
  targetReps: number;
  /** Reps per set; null = not logged yet. */
  sets: (number | null)[];
  /** Indices of warmup sets ticked off. */
  warmupsDone: number[];
}

export interface RestState {
  startedAt: number;
  duration: number;
  label: string;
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
  outcome: string[] | null;
}

export interface BodyWeightEntry {
  id: string;
  date: number;
  weight: number;
}

export interface Settings {
  unit: WeightUnit;
  restSuccess: number;
  restFail: number;
  restWarmup: number;
  warmupsEnabled: boolean;
  keepScreenOn: boolean;
  sounds: boolean;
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
  /** When this copy was saved; used to pick the newest of the two stored copies. */
  savedAt: number;
}

export const CURRENT_SCHEMA = 1;

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// ---------------------------------------------------------------------------
// Defaults

export const CUES: Record<string, string[]> = {
  Squat: [
    'Rest the bar on your upper back, below the bony bump at the base of your neck.',
    'Feet about shoulder-width, toes turned out roughly 30°.',
    'Take a big breath and brace your stomach before each rep.',
    'Sit down between your heels, pushing your knees out over your toes.',
    'Go until your hip crease is just below the top of your knees.',
    'Drive up through your whole foot, chest and hips rising together.',
  ],
  'Bench Press': [
    'Lie with your eyes under the bar and squeeze your shoulder blades together.',
    'Grip a little wider than your shoulders, wrists stacked over elbows.',
    'Feet flat on the floor, slight arch, hips stay on the bench.',
    'Lower the bar to mid-chest with elbows about 45° from your sides.',
    'Press up and slightly back so the bar ends over your shoulders.',
  ],
  'Barbell Row': [
    'Start with the bar on the floor over the middle of your feet.',
    'Hinge until your back is close to flat; grip just outside your knees.',
    'Pull the bar into your upper stomach, driving elbows back.',
    'Return the bar to the floor between every rep.',
    "Keep your back flat and don't heave with your legs.",
  ],
  'Overhead Press': [
    'Bar on your front shoulders, grip just outside shoulder-width.',
    'Squeeze your glutes and brace your stomach.',
    'Press straight up, tipping your head back to clear your chin.',
    'Once the bar passes your forehead, push your head forward under it.',
    'Finish with arms locked and the bar over the middle of your feet.',
  ],
  Deadlift: [
    'Bar over the middle of your feet, about an inch from your shins.',
    'Grip just outside your legs and bend your knees until your shins touch the bar.',
    'Chest up, back flat, big breath held.',
    'Push the floor away, keeping the bar against your legs.',
    'Stand tall with hips and knees locked, then lower with control.',
  ],
};

export const SAFETY: Record<string, string[]> = {
  Squat: [
    'Squat inside a power rack with the safety pins set just below your lowest position.',
    "If a rep won't go up, sit down and back onto the pins and climb out from under the bar.",
    'Practise that bail with a light weight before you need it.',
  ],
  'Bench Press': [
    'Bench inside a rack with the safety pins just below your chest at the bottom.',
    'Wrap your thumbs around the bar; never use a thumbless grip.',
    'No rack? Leave the collars off so you can tilt the plates off one side if you get stuck.',
  ],
  'Overhead Press': ['If a rep stalls, bring the bar back down to your shoulders under control, then rack it.'],
  Deadlift: ["A failed deadlift simply stays on the floor. Don't round your back to force it up."],
  'Barbell Row': ["If you can't keep your back flat, end the set; the bar only has a few inches to drop."],
};

export const CATALOG = [
  'Front Squat', 'Romanian Deadlift', 'Sumo Deadlift', 'Incline Bench Press', 'Close-Grip Bench Press',
  'Pendlay Row', 'Power Clean', 'Good Morning', 'Hip Thrust', 'Barbell Curl', 'Skull Crusher',
  'Chin-up', 'Pull-up', 'Dip', 'Bulgarian Split Squat', 'Lunge',
];

export function makeLift(partial: Partial<Lift> & Pick<Lift, 'name' | 'weight' | 'increment' | 'barWeight'>): Lift {
  return {
    id: newId(),
    sets: 5,
    reps: 5,
    incrementEvery: 1,
    deloadAfter: 3,
    deloadPercent: 10,
    warmupStyle: 'emptyBar',
    cues: [],
    successStreak: 0,
    failStreak: 0,
    deloads: 0,
    ...partial,
  };
}

export function defaultLifts(unit: WeightUnit): Lift[] {
  const u = UNITS[unit];
  const bar = u.defaultBar;
  const rowStart = unit === 'kg' ? 30 : 65;
  const deadStart = unit === 'kg' ? 40 : 95;
  const cues = (n: string) => [...(CUES[n] ?? [])];
  return [
    makeLift({ name: 'Squat', weight: bar, increment: u.smallIncrement, barWeight: bar, cues: cues('Squat') }),
    makeLift({ name: 'Bench Press', weight: bar, increment: u.smallIncrement, barWeight: bar, cues: cues('Bench Press') }),
    makeLift({ name: 'Barbell Row', weight: rowStart, increment: u.smallIncrement, barWeight: bar, warmupStyle: 'fromFloor', cues: cues('Barbell Row') }),
    makeLift({ name: 'Overhead Press', weight: bar, increment: u.smallIncrement, barWeight: bar, cues: cues('Overhead Press') }),
    makeLift({ name: 'Deadlift', weight: deadStart, sets: 1, increment: u.largeIncrement, barWeight: bar, warmupStyle: 'fromFloor', cues: cues('Deadlift') }),
  ];
}

export function defaultSettings(unit: WeightUnit = 'kg'): Settings {
  return {
    unit,
    restSuccess: 180,
    restFail: 300,
    restWarmup: 90,
    warmupsEnabled: true,
    keepScreenOn: true,
    sounds: true,
    plates: [...UNITS[unit].defaultPlates],
    lastExportAt: null,
  };
}

export function defaultData(unit: WeightUnit = 'kg'): AppData {
  const lifts = defaultLifts(unit);
  const id = (n: string) => lifts.find((l) => l.name === n)!.id;
  return {
    schemaVersion: CURRENT_SCHEMA,
    settings: defaultSettings(unit),
    lifts,
    program: {
      name: 'Fivefold 5×5',
      workouts: [
        { id: newId(), name: 'A', liftIds: [id('Squat'), id('Bench Press'), id('Barbell Row')] },
        { id: newId(), name: 'B', liftIds: [id('Squat'), id('Overhead Press'), id('Deadlift')] },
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

export const workoutTitle = (w: Pick<WorkoutTemplate, 'name'>) => `Workout ${w.name}`;

// ---------------------------------------------------------------------------
// Validation. Every loaded or imported file passes through here. The input is
// untrusted: objects are rebuilt field by field, with types, ranges and lengths
// checked, so nothing unexpected (or huge) reaches the app.

export class ValidationError extends Error {}

const MAX_TEXT = 2000;
const MAX_ITEMS = 20000;

type Raw = Record<string, unknown>;

function obj(v: unknown, what: string): Raw {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new ValidationError(`${what} is missing or not an object.`);
  return v as Raw;
}

function arr(v: unknown, what: string, max = MAX_ITEMS): unknown[] {
  if (!Array.isArray(v)) throw new ValidationError(`${what} is not a list.`);
  if (v.length > max) throw new ValidationError(`${what} has too many items.`);
  return v;
}

function num(v: unknown, what: string, min = -1e9, max = 1e9, fallback?: number): number {
  if (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max) return v;
  if (fallback !== undefined && (v === undefined || v === null)) return fallback;
  throw new ValidationError(`${what} is not a valid number.`);
}

function int(v: unknown, what: string, min: number, max: number, fallback?: number): number {
  return Math.round(num(v, what, min, max, fallback));
}

function str(v: unknown, what: string, fallback?: string, max = MAX_TEXT): string {
  if (typeof v === 'string') return v.slice(0, max);
  if (fallback !== undefined && (v === undefined || v === null)) return fallback;
  throw new ValidationError(`${what} is not text.`);
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function id(v: unknown, what: string): string {
  const s = str(v, what, undefined, 100);
  if (!s) throw new ValidationError(`${what} is empty.`);
  return s;
}

function weightUnit(v: unknown): WeightUnit {
  if (v === 'kg' || v === 'lb') return v;
  throw new ValidationError('Unit must be kg or lb.');
}

function warmupStyle(v: unknown): WarmupStyle {
  return v === 'emptyBar' || v === 'fromFloor' || v === 'none' ? v : 'emptyBar';
}

const W = 10000; // generous weight ceiling

function validLift(v: unknown, i: number): Lift {
  const o = obj(v, `Exercise ${i + 1}`);
  const name = str(o.name, `Exercise ${i + 1} name`, undefined, 80).trim() || 'Exercise';
  return {
    id: id(o.id, `Exercise ${i + 1} id`),
    name,
    weight: num(o.weight, `${name} weight`, 0, W),
    sets: int(o.sets, `${name} sets`, 1, 20),
    reps: int(o.reps, `${name} reps`, 1, 50),
    increment: num(o.increment, `${name} increment`, 0, 500),
    incrementEvery: int(o.incrementEvery, `${name} increase frequency`, 1, 10, 1),
    deloadAfter: int(o.deloadAfter, `${name} deload setting`, 0, 10, 3),
    deloadPercent: num(o.deloadPercent, `${name} deload percent`, 0, 90, 10),
    barWeight: num(o.barWeight, `${name} bar weight`, 0, 500),
    warmupStyle: warmupStyle(o.warmupStyle),
    cues: arr(o.cues ?? [], `${name} notes`, 50).map((c, j) => str(c, `${name} note ${j + 1}`, '', 500)),
    successStreak: int(o.successStreak, `${name} streak`, 0, 1000, 0),
    failStreak: int(o.failStreak, `${name} miss streak`, 0, 1000, 0),
    deloads: int(o.deloads, `${name} deload count`, 0, 10000, 0),
  };
}

function validSessionLift(v: unknown, what: string): SessionLift {
  const o = obj(v, what);
  const sets = arr(o.sets, `${what} sets`, 20).map((s) =>
    s === null || s === undefined ? null : int(s, `${what} reps`, 0, 100),
  );
  return {
    id: id(o.id, `${what} id`),
    liftId: id(o.liftId, `${what} exercise`),
    name: str(o.name, `${what} name`, 'Exercise', 80),
    weight: num(o.weight, `${what} weight`, 0, W),
    targetReps: int(o.targetReps, `${what} target`, 1, 50),
    sets,
    warmupsDone: arr(o.warmupsDone ?? [], `${what} warmups`, 20).map((x) => int(x, `${what} warmup`, 0, 20)),
  };
}

function validSession(v: unknown, i: number): Session {
  const what = `Workout ${i + 1}`;
  const o = obj(v, what);
  const rest = o.rest == null ? null : (() => {
    const r = obj(o.rest, `${what} rest`);
    return {
      startedAt: num(r.startedAt, `${what} rest start`, 0, 1e15),
      duration: Math.min(3600, int(r.duration, `${what} rest length`, 0, 1e6)),
      label: str(r.label, `${what} rest label`, 'Rest', 40),
    };
  })();
  return {
    id: id(o.id, `${what} id`),
    workoutId: str(o.workoutId, `${what} template`, '', 100),
    workoutName: str(o.workoutName, `${what} name`, 'Workout', 80),
    startedAt: num(o.startedAt, `${what} date`, 0, 1e15),
    finishedAt: o.finishedAt == null ? null : num(o.finishedAt, `${what} end`, 0, 1e15),
    lifts: arr(o.lifts, `${what} exercises`, 50).map((l, j) => validSessionLift(l, `${what} exercise ${j + 1}`)),
    note: str(o.note, `${what} note`, ''),
    rest,
    outcome: o.outcome == null ? null : arr(o.outcome, `${what} summary`, 50).map((x) => str(x, `${what} summary`, '', 500)),
  };
}

export function validateData(input: unknown): AppData {
  const o = obj(input, 'The file');
  const schemaVersion = int(o.schemaVersion, 'Format version', 0, 1e6);
  if (schemaVersion > CURRENT_SCHEMA) {
    throw new ValidationError(`This file was made by a newer version of Fivefold (format ${schemaVersion}).`);
  }
  const s = obj(o.settings, 'Settings');
  const unit = weightUnit(s.unit);
  const plates = arr(s.plates ?? UNITS[unit].defaultPlates, 'Plates', 30).map((p) => num(p, 'Plate', 0.01, 500));
  const settings: Settings = {
    unit,
    restSuccess: int(s.restSuccess, 'Rest after a full set', 0, 1800, 180),
    restFail: int(s.restFail, 'Rest after missed reps', 0, 1800, 300),
    restWarmup: int(s.restWarmup, 'Rest after warmups', 0, 1800, 90),
    warmupsEnabled: bool(s.warmupsEnabled, true),
    keepScreenOn: bool(s.keepScreenOn, true),
    sounds: bool(s.sounds, true),
    plates: plates.length ? plates : [...UNITS[unit].defaultPlates],
    lastExportAt: s.lastExportAt == null ? null : num(s.lastExportAt, 'Last export', 0, 1e15),
  };

  const lifts = arr(o.lifts, 'Exercises', 500).map(validLift);
  const liftIds = new Set<string>();
  const uniqueLifts = lifts.filter((l) => (liftIds.has(l.id) ? false : (liftIds.add(l.id), true)));

  const p = obj(o.program, 'Program');
  const workouts = arr(p.workouts, 'Workouts', 100).map((w, i) => {
    const wo = obj(w, `Workout ${i + 1}`);
    return {
      id: id(wo.id, `Workout ${i + 1} id`),
      name: str(wo.name, `Workout ${i + 1} name`, String(i + 1), 20),
      liftIds: arr(wo.liftIds, `Workout ${i + 1} exercises`, 50)
        .map((x) => str(x, 'Exercise reference', '', 100))
        .filter((x) => liftIds.has(x)),
    };
  });
  if (workouts.length === 0) throw new ValidationError('The program has no workouts.');
  const nextIndex = int(p.nextIndex, 'Next workout', 0, 1000, 0);
  const program: Program = {
    name: str(p.name, 'Program name', 'Fivefold 5×5', 80),
    workouts,
    trainingDays: [...new Set(arr(p.trainingDays ?? [], 'Training days', 7).map((d) => int(d, 'Training day', 0, 6)))].sort(),
    nextIndex: nextIndex < workouts.length ? nextIndex : 0,
  };

  const history = arr(o.history, 'History').map(validSession).sort((a, b) => a.startedAt - b.startedAt);
  const active = o.active == null ? null : validSession(o.active, 0);
  const bodyWeights = arr(o.bodyWeights ?? [], 'Body weights')
    .map((b, i) => {
      const bo = obj(b, `Body weight ${i + 1}`);
      return {
        id: id(bo.id, 'Body weight id'),
        date: num(bo.date, 'Body weight date', 0, 1e15),
        weight: num(bo.weight, 'Body weight', 0, 2000),
      };
    })
    .sort((a, b) => a.date - b.date);

  return {
    schemaVersion: CURRENT_SCHEMA,
    settings,
    lifts: uniqueLifts,
    program,
    history,
    active,
    bodyWeights,
    breakPromptHandledFor: o.breakPromptHandledFor == null ? null : str(o.breakPromptHandledFor, 'Break marker', '', 100),
    savedAt: typeof o.savedAt === 'number' && Number.isFinite(o.savedAt) && o.savedAt >= 0 ? o.savedAt : 0,
  };
}

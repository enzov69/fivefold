/**
 * Validation for everything loaded from storage or imported from a file. The input is
 * untrusted: objects are rebuilt field by field so nothing unexpected (or huge) gets in.
 *
 * Policy: structural problems (missing objects, wrong types, unknown unit) throw a
 * ValidationError with a readable message. Numbers that are merely out of range are
 * clamped into range, so a value the app itself produced can never make a file unreadable.
 */

import { LIMITS } from './limits';
import { normalizeSetWeights } from './sets';
import type {
  AppData,
  BodyWeightEntry,
  Lift,
  LiftOutcome,
  Outcome,
  Program,
  RestKind,
  RestState,
  Session,
  SessionLift,
  Settings,
  WarmupStyle,
  WeightUnit,
} from './types';
import { CURRENT_SCHEMA } from './types';
import { UNITS } from './units';

export class ValidationError extends Error {
  override name = 'ValidationError';
}

type Raw = Record<string, unknown>;
interface Range {
  readonly min: number;
  readonly max: number;
}

const ANY: Range = { min: -1e15, max: 1e15 };
const TIME: Range = { min: 0, max: LIMITS.time };
const WEIGHT: Range = LIMITS.weight;

function obj(v: unknown, what: string): Raw {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new ValidationError(`${what} is missing or not an object.`);
  return v as Raw;
}

/** A list. Lists longer than `max` are refused unless `truncate` is set. */
function arr(v: unknown, what: string, max: number = LIMITS.listItems, truncate = false): unknown[] {
  if (!Array.isArray(v)) throw new ValidationError(`${what} is not a list.`);
  if (v.length > max) {
    if (!truncate) throw new ValidationError(`${what} has too many items.`);
    return v.slice(0, max);
  }
  return v;
}

/** A finite number, clamped into range. Missing values use the fallback when there is one. */
function num(v: unknown, what: string, range: Range = ANY, fallback?: number): number {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.min(range.max, Math.max(range.min, v));
  if (fallback !== undefined && (v === undefined || v === null || typeof v === 'number')) return fallback;
  throw new ValidationError(`${what} is not a valid number.`);
}

const int = (v: unknown, what: string, range: Range, fallback?: number) => Math.round(num(v, what, range, fallback));

function str(v: unknown, what: string, fallback?: string, max: number = LIMITS.textLength): string {
  if (typeof v === 'string') return v.slice(0, max);
  if (fallback !== undefined && (v === undefined || v === null)) return fallback;
  throw new ValidationError(`${what} is not text.`);
}

const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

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

/** Keeps the first item for each key. */
function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const k = key(item);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

const STREAK: Range = { min: 0, max: 10_000 };

function validLift(v: unknown, i: number): Lift {
  const o = obj(v, `Exercise ${i + 1}`);
  const name = str(o.name, `Exercise ${i + 1} name`, undefined, LIMITS.nameLength).trim() || 'Exercise';
  const lift: Lift = {
    id: id(o.id, `Exercise ${i + 1} id`),
    name,
    weight: num(o.weight, `${name} weight`, WEIGHT),
    sets: int(o.sets, `${name} sets`, LIMITS.sets),
    reps: int(o.reps, `${name} reps`, LIMITS.reps),
    increment: num(o.increment, `${name} increment`, WEIGHT),
    incrementEvery: int(o.incrementEvery, `${name} increase frequency`, LIMITS.incrementEvery, 1),
    deloadAfter: int(o.deloadAfter, `${name} deload setting`, LIMITS.deloadAfter, 3),
    deloadPercent: num(o.deloadPercent, `${name} deload percent`, LIMITS.deloadPercent, 10),
    barWeight: num(o.barWeight, `${name} bar weight`, WEIGHT),
    warmupStyle: warmupStyle(o.warmupStyle),
    cues: arr(o.cues ?? [], `${name} notes`, LIMITS.cues, true).map((c, j) =>
      str(c, `${name} note ${j + 1}`, '', LIMITS.cueLength),
    ),
    successStreak: int(o.successStreak, `${name} streak`, STREAK, 0),
    failStreak: int(o.failStreak, `${name} miss streak`, STREAK, 0),
    deloads: int(o.deloads, `${name} deload count`, STREAK, 0),
  };
  // Optional per-exercise rest; left out when absent so the Settings default applies.
  if (o.restSuccess != null) lift.restSuccess = int(o.restSuccess, `${name} rest after a good set`, LIMITS.restSeconds);
  if (o.restFail != null) lift.restFail = int(o.restFail, `${name} rest after a missed set`, LIMITS.restSeconds);
  return lift;
}

function validSessionLift(v: unknown, what: string): SessionLift {
  const o = obj(v, what);
  const sets = arr(o.sets, `${what} sets`, LIMITS.sets.max, true).map((s) =>
    s === null || s === undefined ? null : int(s, `${what} reps`, { min: 0, max: 100 }),
  );
  const entry: SessionLift = {
    id: id(o.id, `${what} id`),
    liftId: id(o.liftId, `${what} exercise`),
    name: str(o.name, `${what} name`, 'Exercise', LIMITS.nameLength),
    weight: num(o.weight, `${what} weight`, WEIGHT),
    targetReps: int(o.targetReps, `${what} target`, LIMITS.reps),
    sets,
    warmupsDone: [
      ...new Set(arr(o.warmupsDone ?? [], `${what} warmups`, 20, true).map((x) => int(x, `${what} warmup`, { min: 0, max: 20 }))),
    ],
  };
  if (o.skipped === true) entry.skipped = true;
  // Format 3+: per-set weights. Left out entirely when no set differs, so older data reads unchanged.
  if (o.setWeights != null) {
    const raw = arr(o.setWeights, `${what} set weights`, LIMITS.sets.max, true).map((w) =>
      w === null || w === undefined ? null : num(w, `${what} set weight`, WEIGHT),
    );
    const setWeights = normalizeSetWeights({ ...entry, setWeights: raw });
    if (setWeights) entry.setWeights = setWeights;
  }
  return entry;
}

const LEGACY_REST_LABELS: Record<string, RestKind> = { Rest: 'work', 'Longer rest': 'miss', 'Warmup rest': 'warmup' };

function validRest(v: unknown, what: string): RestState | null {
  if (v === undefined || v === null) return null;
  const r = obj(v, `${what} rest`);
  const kind: RestKind =
    r.kind === 'work' || r.kind === 'miss' || r.kind === 'warmup'
      ? r.kind
      : (LEGACY_REST_LABELS[typeof r.label === 'string' ? r.label : ''] ?? 'work');
  return {
    kind,
    startedAt: num(r.startedAt, `${what} rest start`, TIME),
    duration: int(r.duration, `${what} rest length`, LIMITS.restSeconds),
  };
}

function validOutcome(v: unknown, what: string): Outcome {
  if (typeof v === 'string') return { kind: 'note', text: v.slice(0, 500) };
  const o = obj(v, what);
  const w = (key: string) => num(o[key], `${what} ${key}`, WEIGHT, 0);
  const n = (key: string) => int(o[key], `${what} ${key}`, STREAK, 0);
  switch (o.kind) {
    case 'increased':
      return { kind: 'increased', from: w('from'), to: w('to') };
    case 'held':
      return { kind: 'held', weight: w('weight'), remaining: n('remaining') };
    case 'missed':
      return { kind: 'missed', weight: w('weight'), streak: n('streak'), limit: n('limit') };
    case 'deloaded':
      return {
        kind: 'deloaded',
        from: w('from'),
        to: w('to'),
        after: n('after'),
        deloads: n('deloads'),
        increment: w('increment'),
        step: w('step'),
      };
    case 'note':
      return { kind: 'note', text: str(o.text, what, '', 500) };
    default:
      return { kind: 'skipped' };
  }
}

function validOutcomes(v: unknown, what: string): LiftOutcome[] | null {
  if (v === undefined || v === null) return null;
  return arr(v, what, 50, true).map((item, i) => {
    if (typeof item === 'string') return { liftId: '', name: '', outcome: validOutcome(item, what) };
    const o = obj(item, `${what} ${i + 1}`);
    return {
      liftId: str(o.liftId, `${what} exercise`, '', 100),
      name: str(o.name, `${what} name`, '', LIMITS.nameLength),
      outcome: validOutcome(o.outcome, `${what} ${i + 1}`),
    };
  });
}

function validSession(v: unknown, i: number): Session {
  const what = `Workout ${i + 1}`;
  const o = obj(v, what);
  const session: Session = {
    id: id(o.id, `${what} id`),
    workoutId: str(o.workoutId, `${what} template`, '', 100),
    workoutName: str(o.workoutName, `${what} name`, 'Workout', LIMITS.nameLength),
    startedAt: num(o.startedAt, `${what} date`, TIME),
    finishedAt: o.finishedAt == null ? null : num(o.finishedAt, `${what} end`, TIME),
    lifts: arr(o.lifts, `${what} exercises`, LIMITS.liftsPerWorkout, true).map((l, j) =>
      validSessionLift(l, `${what} exercise ${j + 1}`),
    ),
    note: str(o.note, `${what} note`, ''),
    rest: validRest(o.rest, what),
    outcome: validOutcomes(o.outcome, `${what} summary`),
  };
  // Format 3+: when a set was last logged (missing before; left out when absent).
  if (o.lastSetAt != null) session.lastSetAt = num(o.lastSetAt, `${what} last set time`, TIME);
  return session;
}

function validSettings(v: unknown): Settings {
  const s = obj(v, 'Settings');
  const unit = weightUnit(s.unit);
  const plates = [
    ...new Set(
      arr(s.plates ?? UNITS[unit].defaultPlates, 'Plates', LIMITS.plateSizes, true).map((p) => num(p, 'Plate', LIMITS.plate)),
    ),
  ].sort((a, b) => b - a);
  return {
    unit,
    restSuccess: int(s.restSuccess, 'Rest after a full set', LIMITS.restSeconds, 180),
    restFail: int(s.restFail, 'Rest after missed reps', LIMITS.restSeconds, 300),
    restWarmup: int(s.restWarmup, 'Rest after warmups', LIMITS.restSeconds, 90),
    restReminder: int(s.restReminder, 'Rest reminder', LIMITS.restReminder, 60),
    warmupsEnabled: bool(s.warmupsEnabled, true),
    keepScreenOn: bool(s.keepScreenOn, true),
    sounds: bool(s.sounds, true),
    plates: plates.length ? plates : [...UNITS[unit].defaultPlates],
    lastExportAt: s.lastExportAt == null ? null : num(s.lastExportAt, 'Last export', TIME),
  };
}

function validProgram(v: unknown, liftIds: ReadonlySet<string>): Program {
  const p = obj(v, 'Program');
  const workouts = arr(p.workouts, 'Workouts', LIMITS.workouts, true).map((w, i) => {
    const wo = obj(w, `Workout ${i + 1}`);
    return {
      id: id(wo.id, `Workout ${i + 1} id`),
      name: str(wo.name, `Workout ${i + 1} name`, String(i + 1), LIMITS.workoutNameLength),
      liftIds: arr(wo.liftIds, `Workout ${i + 1} exercises`, LIMITS.liftsPerWorkout, true)
        .map((x) => str(x, 'Exercise reference', '', 100))
        .filter((x) => liftIds.has(x)),
    };
  });
  if (workouts.length === 0) throw new ValidationError('The program has no workouts.');
  const nextIndex = int(p.nextIndex, 'Next workout', { min: 0, max: LIMITS.workouts }, 0);
  const program: Program = {
    name: str(p.name, 'Program name', 'Fivefold 5×5', LIMITS.nameLength),
    workouts: uniqueBy(workouts, (w) => w.id),
    trainingDays: [
      ...new Set(arr(p.trainingDays ?? [], 'Training days', 7, true).map((d) => int(d, 'Training day', { min: 0, max: 6 }))),
    ].sort((a, b) => a - b),
    nextIndex: nextIndex < workouts.length ? nextIndex : 0,
  };
  // Optional: the day the next workout was moved to. Anything unusable is dropped, not refused.
  if (typeof p.nextDate === 'number' && Number.isFinite(p.nextDate) && p.nextDate > 0 && p.nextDate <= LIMITS.time) {
    program.nextDate = p.nextDate;
  }
  return program;
}

function validBodyWeight(v: unknown, i: number): BodyWeightEntry {
  const o = obj(v, `Body weight ${i + 1}`);
  return {
    id: id(o.id, 'Body weight id'),
    date: num(o.date, 'Body weight date', TIME),
    weight: num(o.weight, 'Body weight', LIMITS.bodyWeight),
  };
}

/**
 * Reads any supported format and returns the current one. Migrations:
 * - 1 → 2: legacy rest labels and text results are converted where they're read.
 * - 2 → 3: nothing to convert; per-set weights and last-set times are optional and simply absent.
 */
export function validateData(input: unknown): AppData {
  const o = obj(input, 'The file');
  const schemaVersion = int(o.schemaVersion, 'Format version', { min: 0, max: 1e6 });
  if (schemaVersion > CURRENT_SCHEMA) {
    throw new ValidationError(`This file was made by a newer version of Fivefold (format ${schemaVersion}).`);
  }
  const lifts = uniqueBy(arr(o.lifts, 'Exercises', LIMITS.lifts, true).map(validLift), (l) => l.id);
  const program = validProgram(o.program, new Set(lifts.map((l) => l.id)));
  const history = uniqueBy(arr(o.history, 'History').map(validSession), (s) => s.id).sort((a, b) => a.startedAt - b.startedAt);
  const bodyWeights = uniqueBy(arr(o.bodyWeights ?? [], 'Body weights').map(validBodyWeight), (b) => b.id).sort(
    (a, b) => a.date - b.date,
  );
  const data: AppData = {
    schemaVersion: CURRENT_SCHEMA,
    settings: validSettings(o.settings),
    lifts,
    program,
    history,
    active: o.active == null ? null : validSession(o.active, 0),
    bodyWeights,
    breakPromptHandledFor: o.breakPromptHandledFor == null ? null : str(o.breakPromptHandledFor, 'Break marker', '', 100),
    savedAt: num(o.savedAt, 'Save time', TIME, 0),
  };
  // Optional: only an explicit boolean is kept; absent (older data) counts as set up.
  if (typeof o.setupDone === 'boolean') data.setupDone = o.setupDone;
  return data;
}

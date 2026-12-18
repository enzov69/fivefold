/** Workouts in progress: starting one, logging sets, resting, and applying the result. */

import { workoutTitle } from './defaults';
import { applyResult, isComplete, wasAttempted } from './progression';
import { normalizeSetWeights } from './sets';
import type { Lift, LiftOutcome, RestKind, RestState, Session, SessionLift, Settings, WorkoutTemplate } from './types';

/** A fresh, unlogged entry for `lift` in today's workout. */
export function newEntry(lift: Lift, id: string): SessionLift {
  return {
    id,
    liftId: lift.id,
    name: lift.name,
    weight: lift.weight,
    targetReps: lift.reps,
    sets: Array<number | null>(lift.sets).fill(null),
    warmupsDone: [],
  };
}

export function newSession(workout: WorkoutTemplate, lifts: readonly Lift[], now: number, makeId: () => string): Session {
  const byId = new Map(lifts.map((l) => [l.id, l]));
  const entries: SessionLift[] = workout.liftIds
    .map((id) => byId.get(id))
    .filter((l): l is Lift => l !== undefined)
    .map((l) => newEntry(l, makeId()));
  return {
    id: makeId(),
    workoutId: workout.id,
    workoutName: workoutTitle(workout),
    startedAt: now,
    finishedAt: null,
    lifts: entries,
    note: '',
    rest: null,
    outcome: null,
  };
}

export const allSetsLogged = (session: Session): boolean => session.lifts.every(isComplete);

export const unloggedSets = (entry: SessionLift): number => (entry.skipped ? 0 : entry.sets.filter((r) => r === null).length);

/** Per-exercise rest overrides, when the exercise has them. */
export type RestOverrides = Pick<Lift, 'restSuccess' | 'restFail'>;

/** How long a rest lasts: the exercise's own time when it has one, else the Settings default. */
export function restDuration(kind: RestKind, settings: Settings, lift?: RestOverrides): number {
  switch (kind) {
    case 'work':
      return lift?.restSuccess ?? settings.restSuccess;
    case 'miss':
      return lift?.restFail ?? settings.restFail;
    case 'warmup':
      return settings.restWarmup;
  }
}

/**
 * The rest after a set changes from `previous` to `reps`.
 * - A newly logged set starts a fresh rest.
 * - Correcting a logged set adjusts the running rest's length but keeps its clock.
 * - Clearing a set leaves the rest alone (a mis-tap shouldn't cost you your timer).
 * - Once every set is logged there's nothing left to rest for.
 */
export function restAfterSet(
  session: Session,
  entry: SessionLift,
  previous: number | null,
  reps: number | null,
  settings: Settings,
  now: number,
  lift?: RestOverrides,
): RestState | null {
  if (allSetsLogged(session)) return null;
  if (reps === null) return session.rest;
  const kind: RestKind = reps >= entry.targetReps ? 'work' : 'miss';
  if (previous === null) return { kind, startedAt: now, duration: restDuration(kind, settings, lift) };
  if (session.rest === null || session.rest.kind === 'warmup') return session.rest;
  return { kind, startedAt: session.rest.startedAt, duration: restDuration(kind, settings, lift) };
}

/** Resizes a set list, keeping what was logged. */
export function resizeSets(sets: readonly (number | null)[], count: number): (number | null)[] {
  return count > sets.length ? [...sets, ...Array<number | null>(count - sets.length).fill(null)] : sets.slice(0, count);
}

/**
 * What finishing `session` does to each lift (each lift counted once, by its first entry).
 * Returns the updated lift list and an outcome per lift; inputs are not modified.
 */
export function applySession(
  lifts: readonly Lift[],
  session: Session,
  plates: readonly number[],
): { lifts: Lift[]; outcomes: LiftOutcome[] } {
  const next = [...lifts];
  const outcomes: LiftOutcome[] = [];
  const handled = new Set<string>();
  for (const entry of session.lifts) {
    if (handled.has(entry.liftId)) continue;
    handled.add(entry.liftId);
    const i = next.findIndex((l) => l.id === entry.liftId);
    const current = next[i];
    if (!current) continue;
    const { lift, outcome } = applyResult(entry, current, plates);
    next[i] = lift;
    outcomes.push({ liftId: entry.liftId, name: entry.name, outcome });
  }
  return { lifts: next, outcomes };
}

/** True when at least one set of the workout was logged. */
export const anyLogged = (session: Session): boolean => session.lifts.some(wasAttempted);

/** Gives set `index` its own weight (null = back to the work weight). Modifies `entry`. */
export function setSetWeight(entry: SessionLift, index: number, weight: number | null): void {
  if (index < 0 || index >= entry.sets.length) return;
  const list = entry.sets.map((_, i) => entry.setWeights?.[i] ?? null);
  list[index] = weight;
  const tidied = normalizeSetWeights({ ...entry, setWeights: list });
  if (tidied) entry.setWeights = tidied;
  else delete entry.setWeights;
}

/** A workout left open this long with no set logged is treated as forgotten. */
export const FORGOTTEN_AFTER_MS = 3 * 60 * 60 * 1000;

export type ForgottenWorkout = { action: 'finish'; at: number } | { action: 'discard' } | null;

/**
 * What to do with a workout that was left open: finish it as of its last logged set, or
 * discard it when nothing was logged. null while it's still plausibly in progress.
 */
export function forgottenWorkout(session: Session, now: number): ForgottenWorkout {
  if (now - session.startedAt < FORGOTTEN_AFTER_MS) return null;
  if (!anyLogged(session)) return { action: 'discard' };
  // Data from before format 3 has no last-set time; the latest rest is the next best clue.
  const last = Math.max(session.startedAt, session.lastSetAt ?? session.rest?.startedAt ?? session.startedAt);
  if (now - last < FORGOTTEN_AFTER_MS) return null;
  return { action: 'finish', at: last };
}

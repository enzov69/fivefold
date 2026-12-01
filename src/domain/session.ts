/** Workouts in progress: starting one, logging sets, resting, and applying the result. */

import { workoutTitle } from './defaults';
import { applyResult, isComplete, wasAttempted } from './progression';
import type { Lift, LiftOutcome, RestKind, RestState, Session, SessionLift, Settings, WorkoutTemplate } from './types';

export function newSession(workout: WorkoutTemplate, lifts: readonly Lift[], now: number, makeId: () => string): Session {
  const byId = new Map(lifts.map((l) => [l.id, l]));
  const entries: SessionLift[] = workout.liftIds
    .map((id) => byId.get(id))
    .filter((l): l is Lift => l !== undefined)
    .map((l) => ({
      id: makeId(),
      liftId: l.id,
      name: l.name,
      weight: l.weight,
      targetReps: l.reps,
      sets: Array<number | null>(l.sets).fill(null),
      warmupsDone: [],
    }));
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

export const unloggedSets = (entry: SessionLift): number => entry.sets.filter((r) => r === null).length;

export function restDuration(kind: RestKind, settings: Settings): number {
  switch (kind) {
    case 'work':
      return settings.restSuccess;
    case 'miss':
      return settings.restFail;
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
): RestState | null {
  if (allSetsLogged(session)) return null;
  if (reps === null) return session.rest;
  const kind: RestKind = reps >= entry.targetReps ? 'work' : 'miss';
  if (previous === null) return { kind, startedAt: now, duration: restDuration(kind, settings) };
  if (session.rest === null || session.rest.kind === 'warmup') return session.rest;
  return { kind, startedAt: session.rest.startedAt, duration: restDuration(kind, settings) };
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

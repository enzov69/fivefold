/** What's coming up: the next workouts in order, their projected weights and dates. */

import { isSameDay, nextWeekdays, startOfDay } from '../lib/dates';
import { applyResult, wasAttempted } from './progression';
import type { AppData, Lift, Program, SessionLift, WorkoutTemplate } from './types';

export interface Upcoming {
  /** 0 = the next workout. */
  index: number;
  workoutIndex: number;
  workout: WorkoutTemplate;
  lifts: Lift[];
  date: Date | null;
}

/** The next `count` workouts, assuming every set is completed. */
export function project(lifts: readonly Lift[], program: Program, count: number): Upcoming[] {
  if (program.workouts.length === 0 || count <= 0) return [];
  const pool = new Map<string, Lift>();
  for (const l of lifts) if (!pool.has(l.id)) pool.set(l.id, l);
  const start = Math.min(Math.max(0, program.nextIndex), program.workouts.length - 1);
  const result: Upcoming[] = [];
  for (let step = 0; step < count; step++) {
    const workoutIndex = (start + step) % program.workouts.length;
    const workout = program.workouts[workoutIndex];
    if (!workout) break;
    const current = workout.liftIds.map((id) => pool.get(id)).filter((l): l is Lift => l !== undefined);
    result.push({ index: step, workoutIndex, workout, lifts: current, date: null });
    const done = new Set<string>();
    for (const lift of current) {
      if (done.has(lift.id)) continue;
      done.add(lift.id);
      const assumed: SessionLift = {
        id: '',
        liftId: lift.id,
        name: lift.name,
        weight: lift.weight,
        targetReps: lift.reps,
        sets: Array.from({ length: Math.max(1, lift.sets) }, () => lift.reps),
        warmupsDone: [],
      };
      pool.set(lift.id, applyResult(assumed, lift, []).lift);
    }
  }
  return result;
}

/** The day the next workout was moved to, when that's today or later; null otherwise. */
export function movedNextDate(program: Program, now: number): Date | null {
  if (program.nextDate === undefined) return null;
  const moved = startOfDay(new Date(program.nextDate));
  return moved.getTime() >= startOfDay(new Date(now)).getTime() ? moved : null;
}

/**
 * Upcoming workouts with dates on the chosen training days (today counts unless you've already
 * trained). When the next workout was moved to another day, it's on that day and the rest
 * follow on the training days after it.
 */
export function upcomingWorkouts(data: AppData, now: number, count: number): Upcoming[] {
  const list = project(data.lifts, data.program, count);
  const today = new Date(now);
  const moved = movedNextDate(data.program, now);
  let dates: Date[];
  if (moved) {
    dates = [moved, ...nextWeekdays(moved, data.program.trainingDays, list.length - 1, false)];
  } else {
    const trainedToday = data.history.some((s) => isSameDay(new Date(s.startedAt), today));
    dates = nextWeekdays(today, data.program.trainingDays, list.length, !trainedToday);
  }
  return list.map((u, i) => ({ ...u, date: dates[i] ?? null }));
}

export interface LiftEntry {
  date: number;
  sessionId: string;
  entry: SessionLift;
}

/** Every attempted entry for a lift, oldest first. */
export function liftEntries(data: AppData, liftId: string): LiftEntry[] {
  const out: LiftEntry[] = [];
  for (const s of data.history) {
    for (const entry of s.lifts) {
      if (entry.liftId === liftId && wasAttempted(entry)) out.push({ date: s.startedAt, sessionId: s.id, entry });
    }
  }
  return out;
}

/** The most recent attempted entry for a lift. */
export function lastEntry(data: AppData, liftId: string): SessionLift | undefined {
  for (let i = data.history.length - 1; i >= 0; i--) {
    const found = data.history[i]?.lifts.find((l) => l.liftId === liftId && wasAttempted(l));
    if (found) return found;
  }
  return undefined;
}

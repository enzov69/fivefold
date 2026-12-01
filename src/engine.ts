// Pure workout rules: progression, deloads, warmups, plates, projections.
// No UI and no storage, so all of it is unit tested.

import type { Lift, Program, SessionLift, WeightUnit, WorkoutTemplate } from './model';
import { POUNDS_PER_KG, UNITS } from './model';

export const EPSILON = 0.0001;

// ---------------------------------------------------------------------------
// Numbers

/** Removes floating-point noise such as 62.50000001. */
export const tidy = (v: number) => Math.round(v * 1000) / 1000;

export function roundDown(value: number, step: number): number {
  if (step <= 0) return value;
  return tidy(Math.floor((value + EPSILON) / step) * step);
}

export function roundNearest(value: number, step: number): number {
  if (step <= 0) return value;
  return tidy(Math.round(value / step) * step);
}

/** The smallest change your plates allow: one pair of the smallest plate. */
export function loadingStep(plates: number[]): number {
  const positive = plates.filter((p) => p > 0);
  return (positive.length ? Math.min(...positive) : 1.25) * 2;
}

export function convert(weight: number, from: WeightUnit, to: WeightUnit): number {
  if (from === to) return weight;
  return to === 'lb' ? weight * POUNDS_PER_KG : weight / POUNDS_PER_KG;
}

/** 62.5 → "62.5", 60 → "60", 21.25 → "21.25". */
export function clean(v: number): string {
  const t = tidy(v);
  if (Number.isInteger(t)) return String(t);
  return t.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

/** Parses typed numbers, accepting a comma as the decimal mark. */
export function parseNumber(text: string): number | null {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(n) ? n : null;
}

// ---------------------------------------------------------------------------
// Sets

/** Tapping a set: empty → all reps, then one fewer each tap, then back to empty. */
export function nextReps(current: number | null, target: number): number | null {
  if (current === null) return target;
  return current > 0 ? current - 1 : null;
}

export const loggedSets = (s: SessionLift) => s.sets.filter((r) => r !== null).length;
export const wasAttempted = (s: SessionLift) => loggedSets(s) > 0;
export const isSuccess = (s: SessionLift) => s.sets.length > 0 && s.sets.every((r) => r !== null && r >= s.targetReps);
export const totalReps = (s: SessionLift) => s.sets.reduce<number>((a, r) => a + (r ?? 0), 0);
export const bestSetReps = (s: SessionLift) => Math.max(0, ...s.sets.map((r) => r ?? 0));

// ---------------------------------------------------------------------------
// Progression

export type Outcome =
  | { kind: 'increased'; from: number; to: number }
  | { kind: 'held'; weight: number }
  | { kind: 'missed'; weight: number; streak: number; limit: number }
  | { kind: 'deloaded'; from: number; to: number }
  | { kind: 'skipped' };

/**
 * Applies one finished session's result to a lift and says what happened.
 * - Success: counts toward the next increase; adds `increment` once `incrementEvery` is reached.
 * - Miss: same weight next time; after `deloadAfter` misses in a row, drop by `deloadPercent`.
 * - Nothing logged: no change.
 * Returns the updated lift; the input is not modified.
 */
export function applyResult(result: SessionLift, lift: Lift, plates: number[]): { lift: Lift; outcome: Outcome } {
  if (!wasAttempted(result)) return { lift, outcome: { kind: 'skipped' } };
  const next = { ...lift };
  const base = result.weight;

  if (isSuccess(result)) {
    next.failStreak = 0;
    next.successStreak = lift.successStreak + 1;
    if (lift.increment > 0 && next.successStreak >= Math.max(1, lift.incrementEvery)) {
      next.successStreak = 0;
      next.weight = tidy(base + lift.increment);
      return { lift: next, outcome: { kind: 'increased', from: base, to: next.weight } };
    }
    next.weight = base;
    return { lift: next, outcome: { kind: 'held', weight: base } };
  }

  next.successStreak = 0;
  next.failStreak = lift.failStreak + 1;
  if (lift.deloadAfter > 0 && next.failStreak >= lift.deloadAfter) {
    next.failStreak = 0;
    next.deloads = lift.deloads + 1;
    const target = base * (1 - lift.deloadPercent / 100);
    next.weight = Math.max(lift.barWeight, tidy(lift.barWeight + roundDown(target - lift.barWeight, loadingStep(plates))));
    return { lift: next, outcome: { kind: 'deloaded', from: base, to: next.weight } };
  }
  next.weight = base;
  return { lift: next, outcome: { kind: 'missed', weight: base, streak: next.failStreak, limit: lift.deloadAfter } };
}

// ---------------------------------------------------------------------------
// Projection and schedule

export interface Upcoming {
  index: number;
  workoutIndex: number;
  workout: WorkoutTemplate;
  lifts: Lift[];
  date: Date | null;
}

/** The next `count` workouts, assuming every set is completed. */
export function project(lifts: Lift[], program: Program, count: number): Upcoming[] {
  if (program.workouts.length === 0 || count <= 0) return [];
  const pool = new Map<string, Lift>();
  for (const l of lifts) if (!pool.has(l.id)) pool.set(l.id, l);
  const start = Math.min(Math.max(0, program.nextIndex), program.workouts.length - 1);
  const result: Upcoming[] = [];
  for (let step = 0; step < count; step++) {
    const workoutIndex = (start + step) % program.workouts.length;
    const workout = program.workouts[workoutIndex]!;
    const current = workout.liftIds.map((id) => pool.get(id)).filter((l): l is Lift => !!l);
    result.push({ index: step, workoutIndex, workout, lifts: current, date: null });
    const done = new Set<string>();
    for (const lift of current) {
      if (done.has(lift.id)) continue;
      done.add(lift.id);
      const assumed: SessionLift = {
        id: '', liftId: lift.id, name: lift.name, weight: lift.weight, targetReps: lift.reps,
        sets: Array.from({ length: Math.max(1, lift.sets) }, () => lift.reps), warmupsDone: [],
      };
      pool.set(lift.id, applyResult(assumed, lift, []).lift);
    }
  }
  return result;
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Upcoming training dates on the chosen weekdays (0 = Sunday). */
export function trainingDates(from: Date, weekdays: number[], count: number, includeToday: boolean): Date[] {
  if (weekdays.length === 0 || count <= 0) return [];
  const dates: Date[] = [];
  const day = startOfDay(from);
  if (!includeToday) day.setDate(day.getDate() + 1);
  for (let guard = 0; dates.length < count && guard < 400; guard++) {
    if (weekdays.includes(day.getDay())) dates.push(new Date(day));
    day.setDate(day.getDate() + 1);
  }
  return dates;
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86_400_000);
}

// ---------------------------------------------------------------------------
// Warmups

export interface WarmupSet {
  weight: number;
  reps: number;
}

/**
 * Two light sets, then evenly spaced ramp sets: at least 3, more for heavy weights so no
 * jump is bigger than ~20 kg / 45 lb. Reps drop as weight climbs so warmups don't tire you.
 */
export function warmupSets(lift: Pick<Lift, 'barWeight' | 'warmupStyle'>, workWeight: number, unit: WeightUnit, plates: number[]): WarmupSet[] {
  const u = UNITS[unit];
  let start: number;
  switch (lift.warmupStyle) {
    case 'none':
      return [];
    case 'emptyBar':
      start = lift.barWeight;
      break;
    case 'fromFloor':
      start = Math.max(lift.barWeight, u.floorStart);
      break;
  }
  if (workWeight - start < u.minimumJump - EPSILON) return [];

  // Warmups use round numbers (5 kg / 10 lb steps) so they're quick to load between sets.
  const step = Math.max(loadingStep(plates.length ? plates : u.defaultPlates), u.minimumJump);
  const gap = workWeight - start;
  const build = (rampCount: number): WarmupSet[] => {
    const sets: WarmupSet[] = [{ weight: start, reps: 5 }, { weight: start, reps: 5 }];
    let previous = start;
    for (let i = 1; i <= rampCount; i++) {
      const fraction = i / (rampCount + 1);
      const weight = roundDown(start + gap * fraction, step);
      const reps = fraction < 0.5 ? 5 : fraction < 0.75 ? 3 : 2;
      if (weight >= previous + u.minimumJump - EPSILON && weight <= workWeight - u.minimumJump + EPSILON) {
        sets.push({ weight, reps });
        previous = weight;
      }
    }
    return sets;
  };
  const jumpsOk = (sets: WarmupSet[]) =>
    [...sets.map((x) => x.weight), workWeight].every((w, i, all) => i === 0 || w - all[i - 1]! <= u.maximumJump + EPSILON);
  // At least 3 ramp sets, more for heavy weights so no jump is bigger than ~20 kg / 45 lb.
  let count = Math.min(6, Math.max(3, Math.ceil(gap / u.maximumJump - EPSILON) - 1));
  let sets = build(count);
  while (!jumpsOk(sets) && count < 6) sets = build(++count);
  return sets;
}

// ---------------------------------------------------------------------------
// Breaks

/** Suggested deload after time off: none under 2 weeks, 10% to 4 weeks, 20% to 8 weeks, then 30%. */
export function breakDeloadPercent(daysOff: number): number {
  if (daysOff < 14) return 0;
  if (daysOff < 28) return 10;
  if (daysOff < 56) return 20;
  return 30;
}

export function reduced(lift: Lift, percent: number, plates: number[]): Lift {
  const target = lift.weight * (1 - percent / 100);
  return {
    ...lift,
    weight: Math.max(lift.barWeight, tidy(lift.barWeight + roundDown(target - lift.barWeight, loadingStep(plates)))),
    failStreak: 0,
    successStreak: 0,
  };
}

// ---------------------------------------------------------------------------
// Plates

/** Plates per side, largest first, plus any weight your plates can't make. */
export function platesPerSide(total: number, bar: number, available: number[]): { plates: number[]; remainder: number } {
  let perSide = (total - bar) / 2;
  if (perSide <= EPSILON) return { plates: [], remainder: 0 };
  const out: number[] = [];
  for (const plate of available.filter((p) => p > 0).sort((a, b) => b - a)) {
    while (perSide + EPSILON >= plate && out.length < 60) {
      out.push(plate);
      perSide -= plate;
    }
  }
  return { plates: out, remainder: perSide > EPSILON ? tidy(perSide) : 0 };
}

export function loadLabel(total: number, bar: number, unit: WeightUnit): string {
  if (total <= bar + EPSILON) return bar > 0 ? 'Empty bar' : 'Body weight';
  return `${clean((total - bar) / 2)} ${unit} per side`;
}

// ---------------------------------------------------------------------------
// Stats

/** Estimated one-rep max (Epley formula). */
export function estimatedOneRepMax(weight: number, reps: number): number {
  if (reps <= 0) return 0;
  if (reps === 1) return weight;
  return tidy(weight * (1 + reps / 30));
}

/** Rough workout length in minutes, rounded up to 5. */
export function estimatedMinutes(totalSets: number, restSeconds: number, warmups: boolean): number {
  if (totalSets <= 0) return 0;
  const seconds = totalSets * 45 + (totalSets - 1) * restSeconds + (warmups ? 300 : 0);
  return Math.ceil(seconds / 60 / 5) * 5;
}

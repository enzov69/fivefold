/**
 * Linear progression: finish every rep and the weight goes up; miss and you repeat it;
 * miss `deloadAfter` times in a row and it drops `deloadPercent`. Pure functions only.
 */

import { tidy } from '../lib/numbers';
import { loadableAtOrAbove, loadableAtOrBelow, loadingStep } from './plates';
import { workSetReps } from './sets';
import type { Lift, Outcome, SessionLift } from './types';

/** Tapping a set: empty → all reps, then one fewer each tap, then back to empty. */
export function nextReps(current: number | null, target: number): number | null {
  if (current === null) return target;
  return current > 0 ? current - 1 : null;
}

export const loggedSets = (s: SessionLift): number => s.sets.filter((r) => r !== null).length;
/** At least one set logged, and not skipped (a skipped exercise counts as not done at all). */
export const wasAttempted = (s: SessionLift): boolean => !s.skipped && loggedSets(s) > 0;
/** Every set logged, or the exercise was skipped for today. */
export const isComplete = (s: SessionLift): boolean => s.skipped === true || s.sets.every((r) => r !== null);
/** Every set at the work weight hit the target (more reps count too). Sets at another weight don't count. */
export const isSuccess = (s: SessionLift): boolean => {
  const work = workSetReps(s);
  return work.length > 0 && work.every((r) => r !== null && r >= s.targetReps);
};
export const totalReps = (s: SessionLift): number => s.sets.reduce<number>((a, r) => a + (r ?? 0), 0);
export const bestSetReps = (s: SessionLift): number => Math.max(0, ...s.sets.map((r) => r ?? 0));

/** A lift's weight reduced by `percent`, rounded down to something loadable, never below the bar or above today. */
export function reducedWeight(weight: number, percent: number, lift: Pick<Lift, 'barWeight'>, plates: readonly number[]): number {
  if (percent <= 0) return weight;
  const target = weight * (1 - percent / 100);
  const loadable = plates.length ? loadableAtOrBelow(target, lift.barWeight, plates) : Math.max(lift.barWeight, tidy(target));
  return Math.min(weight, Math.max(lift.barWeight, loadable));
}

/**
 * Applies one finished workout's result to a lift and says what happened.
 * Returns the updated lift; the input is not modified.
 */
export function applyResult(result: SessionLift, lift: Lift, plates: readonly number[]): { lift: Lift; outcome: Outcome } {
  if (!wasAttempted(result)) return { lift, outcome: { kind: 'skipped' } };
  const next: Lift = { ...lift };
  const base = result.weight;
  const every = Math.max(1, lift.incrementEvery);

  if (isSuccess(result)) {
    next.failStreak = 0;
    next.successStreak = lift.successStreak + 1;
    if (lift.increment > 0 && next.successStreak >= every) {
      next.successStreak = 0;
      // At least the increment, rounded up to what your plates can load (no 1.25s: 60 → 65 kg).
      const target = base + lift.increment;
      next.weight = plates.length ? loadableAtOrAbove(target, lift.barWeight, plates) : tidy(target);
      return { lift: next, outcome: { kind: 'increased', from: base, to: next.weight } };
    }
    next.weight = base;
    return { lift: next, outcome: { kind: 'held', weight: base, remaining: Math.max(1, every - next.successStreak) } };
  }

  next.successStreak = 0;
  // Capped at the limit: when it can't drop (at the bar), it stays "due a deload" rather than counting on.
  next.failStreak = lift.deloadAfter > 0 ? Math.min(lift.failStreak + 1, lift.deloadAfter) : lift.failStreak + 1;
  next.weight = base;
  const lower = reducedWeight(base, lift.deloadPercent, lift, plates);
  if (lift.deloadAfter > 0 && next.failStreak >= lift.deloadAfter && lower < base) {
    next.failStreak = 0;
    next.deloads = lift.deloads + 1;
    next.weight = lower;
    return {
      lift: next,
      outcome: {
        kind: 'deloaded',
        from: base,
        to: lower,
        after: lift.deloadAfter,
        deloads: next.deloads,
        increment: lift.increment,
        step: loadingStep(plates),
      },
    };
  }
  return { lift: next, outcome: { kind: 'missed', weight: base, streak: next.failStreak, limit: lift.deloadAfter } };
}

/** Suggested deload after time off: none under a week, 5% to 2 weeks, 10% to 4 weeks, 20% to 8 weeks, then 30%. */
export function breakDeloadPercent(daysOff: number): number {
  if (daysOff < 7) return 0;
  if (daysOff < 14) return 5;
  if (daysOff < 28) return 10;
  if (daysOff < 56) return 20;
  return 30;
}

/** A lift after a break: lighter by `percent`, streaks reset. */
export function afterBreak(lift: Lift, percent: number, plates: readonly number[]): Lift {
  return { ...lift, weight: reducedWeight(lift.weight, percent, lift, plates), failStreak: 0, successStreak: 0 };
}

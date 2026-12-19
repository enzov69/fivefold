/**
 * First-run setup: starting weights for a new lifter, or from a recent set for someone who
 * has lifted before. Pure functions only.
 */

import { tidy } from '../lib/numbers';
import { LIMITS } from './limits';
import { loadableAtOrBelow } from './plates';
import { estimatedOneRepMax } from './stats';
import type { Lift, WeightUnit } from './types';
import { UNITS } from './units';

/** Experienced lifters start at this share of their estimated 1-rep max: light enough to build momentum. */
export const START_PERCENT = 55;

/** Reps accepted for a recent set; estimates get unreliable beyond this. */
export const SETUP_REPS = { min: 1, max: 12 } as const;

/**
 * A starting weight from a recent set: about 55% of its estimated 1-rep max, rounded down to
 * something the plates can load, never below the bar. Null when the set can't be used.
 */
export function startFromSet(weight: number, reps: number, bar: number, plates: readonly number[]): number | null {
  if (!(weight > 0) || !Number.isFinite(weight) || !Number.isInteger(reps) || reps < SETUP_REPS.min || reps > SETUP_REPS.max) {
    return null;
  }
  const target = Math.min(LIMITS.weight.max, (estimatedOneRepMax(weight, reps) * START_PERCENT) / 100);
  const loadable = plates.length ? loadableAtOrBelow(target, bar, plates) : tidy(target);
  return Math.max(bar, loadable);
}

/** A typed starting weight, rounded down to something loadable and never below the bar. */
export function startFromWeight(weight: number, bar: number, plates: readonly number[]): number | null {
  if (!(weight >= 0) || !Number.isFinite(weight)) return null;
  const capped = Math.min(LIMITS.weight.max, weight);
  return Math.max(bar, plates.length ? loadableAtOrBelow(capped, bar, plates) : tidy(capped));
}

/**
 * The light default start for a lift with this bar: the bar itself, or a little more for lifts
 * pulled from the floor (row, deadlift) so the plates sit at the right height.
 */
export function beginnerStart(lift: Pick<Lift, 'name' | 'warmupStyle'>, unit: WeightUnit, bar: number): number {
  const starts = UNITS[unit].starts;
  if (lift.name === 'Deadlift') return Math.max(bar, starts.deadlift);
  if (lift.name === 'Barbell Row') return Math.max(bar, starts.row);
  return bar;
}

/** Bar weights offered in setup, lightest first. */
export function barChoices(unit: WeightUnit): number[] {
  return unit === 'kg' ? [10, 15, 20] : [15, 35, 45];
}

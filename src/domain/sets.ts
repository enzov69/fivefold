/**
 * Per-set weights. Most sets are lifted at the exercise's work weight; a set can be given
 * its own weight (a lighter back-off set, say). Progression only counts sets at the work
 * weight; history, volume and the 1-rep-max estimate use each set's actual weight.
 */

import { EPSILON, tidy } from '../lib/numbers';
import { LIMITS } from './limits';
import type { SessionLift } from './types';

type Entry = Pick<SessionLift, 'weight' | 'sets' | 'setWeights'>;

/** The weight lifted for set `i`. */
export const setWeightOf = (entry: Entry, i: number): number => entry.setWeights?.[i] ?? entry.weight;

/** True when set `i` is at the work weight. */
export const atWorkWeight = (entry: Entry, i: number): boolean => Math.abs(setWeightOf(entry, i) - entry.weight) < EPSILON;

/** Reps of the sets lifted at the work weight (the ones progression counts). */
export const workSetReps = (entry: Entry): (number | null)[] => entry.sets.filter((_, i) => atWorkWeight(entry, i));

/** True when any set has its own weight. */
export const hasSetWeights = (entry: Entry): boolean => entry.sets.some((_, i) => !atWorkWeight(entry, i));

/**
 * Tidies a per-set weight list against its entry: one slot per set, null where the set is
 * at the work weight, and undefined when no set differs (so plain entries stay plain).
 */
export function normalizeSetWeights(entry: Entry): (number | null)[] | undefined {
  if (!entry.setWeights) return undefined;
  const list = entry.sets.map((_, i) => {
    const w = entry.setWeights?.[i];
    if (w === null || w === undefined || !Number.isFinite(w)) return null;
    const clamped = tidy(Math.min(LIMITS.weight.max, Math.max(LIMITS.weight.min, w)));
    return Math.abs(clamped - entry.weight) < EPSILON ? null : clamped;
  });
  return list.some((w) => w !== null) ? list : undefined;
}

/** Total weight moved: reps × weight over every logged set. */
export const entryVolume = (entry: Entry): number =>
  tidy(entry.sets.reduce<number>((sum, reps, i) => sum + (reps ?? 0) * setWeightOf(entry, i), 0));

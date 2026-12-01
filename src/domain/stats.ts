import { tidy } from '../lib/numbers';

/** Estimated one-rep max (Epley formula). A guide for charts, not a target. */
export function estimatedOneRepMax(weight: number, reps: number): number {
  if (reps <= 0) return 0;
  if (reps === 1) return weight;
  return tidy(weight * (1 + reps / 30));
}

const SECONDS_PER_SET = 45;
const WARMUP_SECONDS = 300;

/** Rough workout length in minutes, rounded up to 5. */
export function estimatedMinutes(totalSets: number, restSeconds: number, warmups: boolean): number {
  if (totalSets <= 0) return 0;
  const seconds = totalSets * SECONDS_PER_SET + (totalSets - 1) * restSeconds + (warmups ? WARMUP_SECONDS : 0);
  return Math.ceil(seconds / 60 / 5) * 5;
}

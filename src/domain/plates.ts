/**
 * Plate math. Plates are assumed to come in pairs with as many of each size as needed.
 * Loads are solved exactly (fewest plates), not greedily: 70 kg on a 20 kg bar with
 * 20/15/10 plates is 15 + 10 per side, which a largest-first approach misses.
 */

import { clean, EPSILON, tidy } from '../lib/numbers';
import type { WeightUnit } from './types';

const SCALE = 100; // work in hundredths so 1.25 and 2.5 are exact integers
const MAX_PER_SIDE = 2500;

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

interface Solution {
  unit: number;
  sizes: number[];
  /** fewest[k] = fewest plates making k units per side (Infinity if impossible); choice[k] = plate used last. */
  fewest: Float64Array;
  choice: Int32Array;
}

const cache = new Map<string, Solution>();

function solve(available: readonly number[]): Solution | null {
  const sizes = [...new Set(available.filter((p) => p > 0).map((p) => Math.round(p * SCALE)))].sort((a, b) => b - a);
  if (sizes.length === 0) return null;
  const key = sizes.join(',');
  const hit = cache.get(key);
  if (hit) return hit;
  const unit = sizes.reduce(gcd);
  const steps = sizes.map((s) => s / unit);
  const max = Math.ceil((MAX_PER_SIDE * SCALE) / unit);
  const fewest = new Float64Array(max + 1).fill(Number.POSITIVE_INFINITY);
  const choice = new Int32Array(max + 1).fill(-1);
  fewest[0] = 0;
  for (let k = 1; k <= max; k++) {
    for (let i = 0; i < steps.length; i++) {
      const prev = k - (steps[i] ?? 0);
      if (prev >= 0 && (fewest[prev] ?? Number.POSITIVE_INFINITY) + 1 < (fewest[k] ?? Number.POSITIVE_INFINITY)) {
        fewest[k] = (fewest[prev] ?? 0) + 1;
        choice[k] = i;
      }
    }
  }
  const solution = { unit, sizes, fewest, choice };
  if (cache.size > 20) cache.clear();
  cache.set(key, solution);
  return solution;
}

/** The heaviest per-side load (in units) not above `target` units. */
function bestAtOrBelow(s: Solution, target: number): number {
  for (let k = Math.min(target, s.fewest.length - 1); k > 0; k--) {
    if (Number.isFinite(s.fewest[k] ?? Number.POSITIVE_INFINITY)) return k;
  }
  return 0;
}

function platesFor(s: Solution, units: number): number[] {
  const out: number[] = [];
  for (let k = units; k > 0; ) {
    const i = s.choice[k] ?? -1;
    if (i < 0) break;
    const size = s.sizes[i] ?? 0;
    out.push(size / SCALE);
    k -= size / s.unit;
  }
  return out.sort((a, b) => b - a);
}

/** Plates per side, largest first, plus any weight per side the plates can't make. */
export function platesPerSide(total: number, bar: number, available: readonly number[]): { plates: number[]; remainder: number } {
  const perSide = (total - bar) / 2;
  if (perSide <= EPSILON) return { plates: [], remainder: 0 };
  const s = solve(available);
  if (!s) return { plates: [], remainder: tidy(perSide) };
  const target = Math.floor((perSide * SCALE + EPSILON) / s.unit);
  const units = bestAtOrBelow(s, target);
  const plates = platesFor(s, units);
  const loaded = plates.reduce((a, p) => a + p, 0);
  const remainder = tidy(perSide - loaded);
  return { plates, remainder: remainder > EPSILON ? remainder : 0 };
}

/** The heaviest total you can load that isn't above `total` (never below the bar). */
export function loadableAtOrBelow(total: number, bar: number, available: readonly number[]): number {
  if (total <= bar + EPSILON) return bar;
  const { plates } = platesPerSide(total, bar, available);
  return tidy(bar + 2 * plates.reduce((a, p) => a + p, 0));
}

/** The lightest total you can load that isn't below `total` (the bar when `total` is at or under it). */
export function loadableAtOrAbove(total: number, bar: number, available: readonly number[]): number {
  if (total <= bar + EPSILON) return bar;
  const s = solve(available);
  if (!s) return tidy(total);
  const target = Math.ceil(((total - bar) / 2) * (SCALE / s.unit) - EPSILON);
  for (let k = target; k < s.fewest.length; k++) {
    if (Number.isFinite(s.fewest[k] ?? Number.POSITIVE_INFINITY)) return tidy(bar + (2 * k * s.unit) / SCALE);
  }
  return loadableAtOrBelow(total, bar, available);
}

/** The smallest change your plates allow: one pair of the smallest plate. */
export function loadingStep(available: readonly number[]): number {
  const positive = available.filter((p) => p > 0);
  return (positive.length ? Math.min(...positive) : 1.25) * 2;
}

/** "25 + 10 + 2.5 kg per side", "Empty bar" or "Bodyweight". */
export function loadLabel(total: number, bar: number, unit: WeightUnit, available: readonly number[]): string {
  if (total <= bar + EPSILON) return bar > 0 ? 'Empty bar' : 'Bodyweight';
  const { plates, remainder } = platesPerSide(total, bar, available);
  if (plates.length === 0 || remainder > 0) return `${clean((total - bar) / 2)} ${unit} per side`;
  return `${plates.map(clean).join(' + ')} ${unit} per side`;
}

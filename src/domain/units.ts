import type { WeightUnit } from './types';

export interface UnitInfo {
  defaultBar: number;
  defaultPlates: readonly number[];
  smallIncrement: number;
  largeIncrement: number;
  /** Smallest jump between two warmup sets. */
  minimumJump: number;
  /** Largest jump between warmup sets before another set is added. */
  maximumJump: number;
  /** First warmup weight for lifts that start from the floor (a bar with two full-size plates' height). */
  floorStart: number;
  /** Default starting weights for a new lifter. */
  starts: { row: number; deadlift: number };
}

export const UNITS: Readonly<Record<WeightUnit, UnitInfo>> = {
  kg: {
    defaultBar: 20,
    defaultPlates: [25, 20, 15, 10, 5, 2.5, 1.25],
    smallIncrement: 2.5,
    largeIncrement: 5,
    minimumJump: 5,
    maximumJump: 20,
    floorStart: 40,
    starts: { row: 30, deadlift: 40 },
  },
  lb: {
    defaultBar: 45,
    defaultPlates: [45, 35, 25, 10, 5, 2.5],
    smallIncrement: 5,
    largeIncrement: 10,
    minimumJump: 10,
    maximumJump: 45,
    floorStart: 95,
    starts: { row: 65, deadlift: 95 },
  },
};

export const POUNDS_PER_KG = 2.20462;

export function convert(weight: number, from: WeightUnit, to: WeightUnit): number {
  if (from === to) return weight;
  return to === 'lb' ? weight * POUNDS_PER_KG : weight / POUNDS_PER_KG;
}

import { describe, expect, it } from 'vitest';
import { platesPerSide } from '../../src/domain/plates';
import { warmupSets } from '../../src/domain/warmups';
import { aLift, KG_PLATES, LB_PLATES } from '../helpers/builders';

const weights = (sets: { weight: number }[]) => sets.map((s) => s.weight);

describe('warmupSets', () => {
  it('builds the squat warmup', () => {
    const sets = warmupSets(aLift(), 62.5, 'kg', KG_PLATES);
    expect(weights(sets)).toEqual([20, 20, 30, 40, 50]);
    expect(sets.map((s) => s.reps)).toEqual([5, 5, 5, 3, 2]);
  });

  it('skips warmups at or near the bar', () => {
    expect(warmupSets(aLift(), 20, 'kg', KG_PLATES)).toEqual([]);
    expect(warmupSets(aLift(), 22.5, 'kg', KG_PLATES)).toEqual([]);
    expect(warmupSets(aLift(), 25, 'kg', KG_PLATES)).toEqual([]);
    expect(warmupSets(aLift({ barWeight: 45 }), 55, 'lb', LB_PLATES)).toEqual([]);
    expect(warmupSets(aLift({ warmupStyle: 'fromFloor' }), 45, 'kg', KG_PLATES)).toEqual([]);
    expect(weights(warmupSets(aLift(), 27.5, 'kg', KG_PLATES))).toEqual([20, 20]);
  });

  it('respects warmups turned off', () => {
    expect(warmupSets(aLift({ warmupStyle: 'none' }), 100, 'kg', KG_PLATES)).toEqual([]);
  });

  it('keeps jumps at most 20 kg for heavy weights', () => {
    const all = [...weights(warmupSets(aLift(), 140, 'kg', KG_PLATES)), 140];
    for (let i = 1; i < all.length; i++) expect((all[i] ?? 0) - (all[i - 1] ?? 0)).toBeLessThanOrEqual(20);
  });

  it('always climbs and stays at least 5 kg under the work weight', () => {
    for (let work = 20; work <= 250; work += 2.5) {
      const sets = warmupSets(aLift(), work, 'kg', KG_PLATES);
      const ramp = weights(sets.slice(2));
      expect(ramp).toEqual([...ramp].sort((a, b) => a - b));
      for (const s of sets) expect(s.weight).toBeLessThanOrEqual(work - 5 + 1e-9);
    }
  });

  it('only suggests weights your plates can load', () => {
    const plateSets = [KG_PLATES, [20, 10, 5], [25, 15, 2.5], [20, 15, 10, 1.25]];
    for (const plates of plateSets) {
      for (const bar of [15, 20]) {
        for (let work = bar; work <= 200; work += 2.5) {
          for (const s of warmupSets(aLift({ barWeight: bar }), work, 'kg', plates)) {
            expect(platesPerSide(s.weight, bar, plates).remainder, `${s.weight} on ${bar} with ${plates}`).toBe(0);
          }
        }
      }
    }
  });

  it('starts floor lifts at floor height', () => {
    expect(warmupSets(aLift({ warmupStyle: 'fromFloor' }), 80, 'kg', KG_PLATES)[0]?.weight).toBe(40);
  });

  it('works in pounds', () => {
    const sets = warmupSets(aLift({ barWeight: 45 }), 225, 'lb', LB_PLATES);
    expect(sets[0]?.weight).toBe(45);
    const all = [...weights(sets), 225];
    for (let i = 1; i < all.length; i++) expect((all[i] ?? 0) - (all[i - 1] ?? 0)).toBeLessThanOrEqual(45);
  });
});

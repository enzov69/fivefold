import { describe, expect, it } from 'vitest';
import { loadableAtOrAbove, loadableAtOrBelow, loadingStep, loadLabel, platesPerSide } from '../../src/domain/plates';
import { KG_PLATES, LB_PLATES } from '../helpers/builders';

describe('platesPerSide', () => {
  it('loads standard weights', () => {
    expect(platesPerSide(62.5, 20, KG_PLATES)).toEqual({ plates: [20, 1.25], remainder: 0 });
    expect(platesPerSide(225, 45, LB_PLATES)).toEqual({ plates: [45, 45], remainder: 0 });
    expect(platesPerSide(20, 20, KG_PLATES)).toEqual({ plates: [], remainder: 0 });
  });

  it('finds exact loads a largest-first approach misses', () => {
    // 25 per side with 20/15/10 plates: greedy takes 20 and gets stuck; 15 + 10 works.
    expect(platesPerSide(70, 20, [20, 15, 10])).toEqual({ plates: [15, 10], remainder: 0 });
  });

  it('reports what the plates cannot make', () => {
    expect(platesPerSide(21, 20, [2.5])).toEqual({ plates: [], remainder: 0.5 });
    expect(platesPerSide(26, 20, [2.5])).toEqual({ plates: [2.5], remainder: 0.5 });
  });

  it('handles no plates at all', () => {
    expect(platesPerSide(40, 20, [])).toEqual({ plates: [], remainder: 10 });
  });
});

describe('loadable weights', () => {
  it('rounds down to what the plates can make', () => {
    expect(loadableAtOrBelow(63, 20, KG_PLATES)).toBe(62.5);
    expect(loadableAtOrBelow(19, 20, KG_PLATES)).toBe(20);
    expect(loadableAtOrBelow(69, 20, [20, 15, 10])).toBe(60);
  });
  it('rounds up to what the plates can make', () => {
    expect(loadableAtOrAbove(62.5, 20, KG_PLATES)).toBe(62.5);
    expect(loadableAtOrAbove(62.5, 20, [20, 10, 5, 2.5])).toBe(65);
    expect(loadableAtOrAbove(61, 20, KG_PLATES)).toBe(62.5);
    expect(loadableAtOrAbove(19, 20, KG_PLATES)).toBe(20);
    expect(loadableAtOrAbove(61, 20, [20, 15, 10])).toBe(70);
    expect(loadableAtOrAbove(140, 45, LB_PLATES)).toBe(140);
    expect(loadableAtOrAbove(140, 45, [45, 25, 10, 5])).toBe(145);
    expect(loadableAtOrAbove(40, 20, [])).toBe(40);
  });
  it('steps by one pair of the smallest plate', () => {
    expect(loadingStep(KG_PLATES)).toBe(2.5);
    expect(loadingStep(LB_PLATES)).toBe(5);
    expect(loadingStep([])).toBe(2.5);
  });
});

describe('loadLabel', () => {
  it('describes the load', () => {
    expect(loadLabel(20, 20, 'kg', KG_PLATES)).toBe('Empty bar');
    expect(loadLabel(0, 0, 'kg', KG_PLATES)).toBe('Bodyweight');
    expect(loadLabel(62.5, 20, 'kg', KG_PLATES)).toBe('20 + 1.25 kg per side');
    expect(loadLabel(135, 45, 'lb', LB_PLATES)).toBe('45 lb per side');
  });
  it('falls back to the weight per side when the plates cannot make it', () => {
    expect(loadLabel(21, 20, 'kg', [2.5])).toBe('0.5 kg per side');
  });
});

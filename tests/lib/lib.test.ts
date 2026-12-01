import { describe, expect, it } from 'vitest';
import { daysBetween, nextWeekdays, rangeStart } from '../../src/lib/dates';
import { displayNumber, formatReps, formatWeight, mmss, plural } from '../../src/lib/format';
import { clamp, clampInt, clean, parseNumber, roundDown, roundNearest } from '../../src/lib/numbers';
import { niceTicks } from '../../src/lib/ticks';
import { NOW } from '../helpers/builders';

describe('numbers', () => {
  it('prints clean numbers', () => {
    expect([62.5, 60, 21.25, 0.1 + 0.2].map(clean)).toEqual(['62.5', '60', '21.25', '0.3']);
  });
  it('parses typed numbers with a comma or a dot', () => {
    expect(parseNumber('62,5')).toBe(62.5);
    expect(parseNumber(' 70 ')).toBe(70);
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('Infinity')).toBeNull();
  });
  it('rounds and clamps', () => {
    expect(roundDown(56.25, 2.5)).toBe(55);
    expect(roundDown(57.5, 2.5)).toBe(57.5);
    expect(roundNearest(47.6, 2.5)).toBe(47.5);
    expect(clamp(12, 0, 10)).toBe(10);
    expect(clampInt(Number.NaN, 1, 5)).toBe(1);
    expect(clampInt(2.6, 1, 5)).toBe(3);
  });
});

describe('format', () => {
  it('pluralises', () => {
    expect([plural(1, 'set'), plural(2, 'set'), plural(0, 'entry', 'entries')]).toEqual(['1 set', '2 sets', '0 entries']);
  });
  it('shows weights to plate precision, and converted weights to one decimal', () => {
    expect(formatWeight(62.5, 'kg')).toBe('62.5 kg');
    expect(formatWeight(1.25, 'kg')).toBe('1.25 kg');
    expect(displayNumber(47.627)).toBe('47.6');
    expect(displayNumber(104.9994)).toBe('105');
  });
  it('formats reps and times', () => {
    expect(formatReps([5, 4, null])).toBe('5 4 x');
    expect(formatReps([5, 4], '/')).toBe('5/4');
    expect(mmss(95)).toBe('1:35');
    expect(mmss(-3)).toBe('0:00');
  });
});

describe('dates', () => {
  it('lists training days on chosen weekdays', () => {
    const thursday = new Date(NOW);
    expect(nextWeekdays(thursday, [1, 3, 5], 3, true).map((d) => d.getDate())).toEqual([27, 30, 2]);
    expect(nextWeekdays(thursday, [4], 1, false)[0]?.getDate()).toBe(3);
    expect(nextWeekdays(thursday, [4], 1, true)[0]?.getDate()).toBe(26);
    expect(nextWeekdays(thursday, [], 3, true)).toEqual([]);
  });
  it('counts calendar days, not 24-hour periods', () => {
    expect(daysBetween(new Date(2026, 10, 26, 23), new Date(2026, 10, 27, 1))).toBe(1);
  });
  it('starts ranges at the right time', () => {
    expect(new Date(rangeStart('3M', NOW)).getMonth()).toBe(7);
    expect(rangeStart('All', NOW)).toBe(0);
  });
});

describe('niceTicks', () => {
  it('uses round steps that cover the data', () => {
    expect(niceTicks(52.5, 87.5)).toEqual([50, 60, 70, 80, 90]);
    expect(niceTicks(100, 102.5)).toEqual([100, 101, 102, 103]);
    expect(niceTicks(20, 20)).toContain(20);
  });
  it('always covers the range', () => {
    for (const [lo, hi] of [
      [0, 1],
      [3, 7],
      [45, 315],
      [60.2, 60.9],
    ] as const) {
      const ticks = niceTicks(lo, hi);
      expect(ticks[0]).toBeLessThanOrEqual(lo);
      expect(ticks.at(-1)).toBeGreaterThanOrEqual(hi);
      expect(ticks.length).toBeGreaterThanOrEqual(2);
      expect(ticks.length).toBeLessThanOrEqual(6);
    }
  });
});

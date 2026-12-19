import { describe, expect, it } from 'vitest';
import { afterBreak, applyResult, breakDeloadPercent, nextReps, reducedWeight } from '../../src/domain/progression';
import { aLift, anEntry, KG_PLATES, LB_PLATES } from '../helpers/builders';

const FULL = [5, 5, 5, 5, 5];
const MISS = [5, 5, 5, 4, 3];

describe('nextReps (tapping a set)', () => {
  it('cycles full → one fewer … → 0 → not logged', () => {
    expect(nextReps(null, 5)).toBe(5);
    expect(nextReps(5, 5)).toBe(4);
    expect(nextReps(1, 5)).toBe(0);
    expect(nextReps(0, 5)).toBeNull();
  });
});

describe('applyResult', () => {
  it('adds the increment after a successful workout', () => {
    const { lift, outcome } = applyResult(anEntry(FULL), aLift(), KG_PLATES);
    expect(outcome).toEqual({ kind: 'increased', from: 60, to: 62.5 });
    expect(lift.weight).toBe(62.5);
  });

  it('rounds an increase up to what your plates can load', () => {
    const noSmallPlates = [20, 10, 5, 2.5];
    const { lift, outcome } = applyResult(anEntry(FULL), aLift(), noSmallPlates);
    expect(outcome).toEqual({ kind: 'increased', from: 60, to: 65 });
    expect(lift.weight).toBe(65);
    const deadlift = applyResult(anEntry([5], { weight: 100 }), aLift({ weight: 100, increment: 5, sets: 1 }), noSmallPlates);
    expect(deadlift.lift.weight).toBe(105);
  });

  it('repeats the weight after a miss and counts the streak', () => {
    const { lift, outcome } = applyResult(anEntry(MISS), aLift(), KG_PLATES);
    expect(outcome).toEqual({ kind: 'missed', weight: 60, streak: 1, limit: 3 });
    expect(lift.weight).toBe(60);
  });

  it('counts an unlogged set as a miss', () => {
    expect(applyResult(anEntry([5, 5, 5, 5, null]), aLift(), KG_PLATES).lift.failStreak).toBe(1);
  });

  it('skips a lift with nothing logged and returns it unchanged', () => {
    const before = aLift();
    const { lift, outcome } = applyResult(anEntry([null, null, null, null, null]), before, KG_PLATES);
    expect(outcome.kind).toBe('skipped');
    expect(lift).toBe(before);
  });

  it('deloads after three misses in a row, rounded down to a loadable weight', () => {
    let lift = aLift({ weight: 62.5 });
    for (let i = 0; i < 2; i++) lift = applyResult(anEntry(MISS, { weight: 62.5 }), lift, KG_PLATES).lift;
    const r = applyResult(anEntry(MISS, { weight: 62.5 }), lift, KG_PLATES);
    // 62.5 × 0.9 = 56.25 → 55 (2.5 kg steps with 1.25 kg plates)
    expect(r.outcome).toMatchObject({ kind: 'deloaded', from: 62.5, to: 55, after: 3, deloads: 1 });
    expect(r.lift).toMatchObject({ weight: 55, failStreak: 0, deloads: 1 });
  });

  it('a success resets the miss streak', () => {
    let lift = applyResult(anEntry(MISS), aLift(), KG_PLATES).lift;
    lift = applyResult(anEntry(FULL), lift, KG_PLATES).lift;
    expect(lift).toMatchObject({ failStreak: 0, weight: 62.5 });
  });

  it('never deloads below the bar, and reports a miss instead of a no-op deload', () => {
    const lift = aLift({ weight: 20, deloadAfter: 1 });
    const r = applyResult(anEntry([1, 0, 0, 0, 0], { weight: 20 }), lift, KG_PLATES);
    expect(r.lift.weight).toBe(20);
    expect(r.outcome.kind).toBe('missed');
  });

  it('stops counting misses at the limit when it is already at the bar', () => {
    let lift = aLift({ weight: 20 });
    for (let i = 0; i < 5; i++) {
      const r = applyResult(anEntry(MISS, { weight: 20 }), lift, KG_PLATES);
      lift = r.lift;
      expect(r.outcome).toMatchObject({ kind: 'missed', weight: 20, streak: Math.min(i + 1, 3), limit: 3 });
    }
    expect(lift.failStreak).toBe(3);
  });

  it('floors a pound deload at the 45 lb bar', () => {
    const lift = aLift({ weight: 50, barWeight: 45, increment: 5, deloadAfter: 1 });
    const r = applyResult(anEntry(MISS, { weight: 50 }), lift, LB_PLATES);
    expect(r.outcome).toMatchObject({ kind: 'deloaded', from: 50, to: 45 });
  });

  it('increases every third good workout when asked to', () => {
    let lift = aLift({ incrementEvery: 3 });
    const outcomes = [];
    for (let i = 0; i < 3; i++) {
      const r = applyResult(anEntry(FULL), lift, KG_PLATES);
      outcomes.push(r.outcome);
      lift = r.lift;
    }
    expect(outcomes).toEqual([
      { kind: 'held', weight: 60, remaining: 2 },
      { kind: 'held', weight: 60, remaining: 1 },
      { kind: 'increased', from: 60, to: 62.5 },
    ]);
  });

  it('progresses from the weight actually lifted', () => {
    expect(applyResult(anEntry(FULL, { weight: 50 }), aLift({ weight: 60 }), KG_PLATES).lift.weight).toBe(52.5);
  });

  it('does not modify its input', () => {
    const lift = aLift();
    applyResult(anEntry(FULL), lift, KG_PLATES);
    expect(lift.weight).toBe(60);
  });
});

describe('reducedWeight', () => {
  it('rounds down to a loadable weight', () => {
    expect(reducedWeight(100, 10, { barWeight: 20 }, KG_PLATES)).toBe(90);
    expect(reducedWeight(62.5, 10, { barWeight: 20 }, KG_PLATES)).toBe(55);
  });
  it('never goes below the bar or above the starting weight', () => {
    expect(reducedWeight(22.5, 30, { barWeight: 20 }, KG_PLATES)).toBe(20);
    expect(reducedWeight(15, 10, { barWeight: 20 }, KG_PLATES)).toBe(15);
    expect(reducedWeight(60, 0, { barWeight: 20 }, KG_PLATES)).toBe(60);
  });
  it('rounds relative to the bar, not to round numbers', () => {
    // 15 kg bar, 2.5 kg plates only: loadable weights are 15, 20, 25, …
    expect(reducedWeight(50, 10, { barWeight: 15 }, [2.5])).toBe(45);
  });
});

describe('breaks', () => {
  it('suggests deloads by time off, at the 1, 2, 4 and 8 week boundaries', () => {
    const days = [0, 6, 7, 13, 14, 27, 28, 55, 56, 400];
    expect(days.map(breakDeloadPercent)).toEqual([0, 0, 5, 5, 10, 10, 20, 20, 30, 30]);
  });
  it('lowers weight and resets streaks', () => {
    const lift = afterBreak(aLift({ weight: 100, failStreak: 2, successStreak: 1 }), 10, KG_PLATES);
    expect(lift).toMatchObject({ weight: 90, failStreak: 0, successStreak: 0 });
  });
});

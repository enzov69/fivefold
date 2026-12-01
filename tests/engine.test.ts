import { describe, expect, it } from 'vitest';
import * as E from '../src/engine';
import { UNITS, defaultData, makeLift, type SessionLift } from '../src/model';

const kgPlates = UNITS.kg.defaultPlates;
const lift = (weight = 60, increment = 2.5) => makeLift({ name: 'Squat', weight, increment, barWeight: 20 });
const result = (sets: (number | null)[], weight = 60, targetReps = 5): SessionLift => ({
  id: 'x', liftId: 'l', name: 'Squat', weight, targetReps, sets, warmupsDone: [],
});

describe('set taps', () => {
  it('cycles full → fewer reps → empty', () => {
    expect(E.nextReps(null, 5)).toBe(5);
    expect(E.nextReps(5, 5)).toBe(4);
    expect(E.nextReps(1, 5)).toBe(0);
    expect(E.nextReps(0, 5)).toBeNull();
  });
});

describe('progression', () => {
  it('adds the increment after a successful workout', () => {
    const { lift: l, outcome } = E.applyResult(result([5, 5, 5, 5, 5]), lift(), kgPlates);
    expect(outcome).toEqual({ kind: 'increased', from: 60, to: 62.5 });
    expect(l.weight).toBe(62.5);
  });

  it('repeats the weight after a miss', () => {
    const { lift: l, outcome } = E.applyResult(result([5, 5, 5, 4, 3]), lift(), kgPlates);
    expect(outcome).toEqual({ kind: 'missed', weight: 60, streak: 1, limit: 3 });
    expect(l.weight).toBe(60);
  });

  it('counts an unlogged set as a miss', () => {
    const { lift: l } = E.applyResult(result([5, 5, 5, 5, null]), lift(), kgPlates);
    expect(l.failStreak).toBe(1);
  });

  it('skips a lift with nothing logged', () => {
    const before = lift();
    const { lift: l, outcome } = E.applyResult(result([null, null, null, null, null]), before, kgPlates);
    expect(outcome.kind).toBe('skipped');
    expect(l).toBe(before);
  });

  it('deloads 10% after three misses in a row, rounded down to loadable weight', () => {
    let l = lift(62.5);
    for (let i = 0; i < 2; i++) l = E.applyResult(result([5, 5, 4, 4, 4], 62.5), l, kgPlates).lift;
    const r = E.applyResult(result([5, 5, 4, 4, 4], 62.5), l, kgPlates);
    expect(r.outcome).toEqual({ kind: 'deloaded', from: 62.5, to: 55 }); // 56.25 → 55
    expect(r.lift.failStreak).toBe(0);
    expect(r.lift.deloads).toBe(1);
  });

  it('a success resets the miss streak', () => {
    let l = E.applyResult(result([5, 5, 5, 5, 3]), lift(), kgPlates).lift;
    l = E.applyResult(result([5, 5, 5, 5, 5]), l, kgPlates).lift;
    expect(l.failStreak).toBe(0);
    expect(l.weight).toBe(62.5);
  });

  it('never deloads below the bar', () => {
    const l = { ...lift(20), deloadAfter: 1 };
    expect(E.applyResult(result([1, 0, 0, 0, 0], 20), l, [1.25]).lift.weight).toBe(20);
  });

  it('can increase every second good workout', () => {
    let l = { ...lift(), incrementEvery: 2 };
    const first = E.applyResult(result([5, 5, 5, 5, 5]), l, kgPlates);
    expect(first.outcome).toEqual({ kind: 'held', weight: 60 });
    l = first.lift;
    expect(E.applyResult(result([5, 5, 5, 5, 5]), l, kgPlates).outcome).toEqual({ kind: 'increased', from: 60, to: 62.5 });
  });

  it('progresses from the weight actually lifted', () => {
    expect(E.applyResult(result([5, 5, 5, 5, 5], 50), lift(60), kgPlates).lift.weight).toBe(52.5);
  });

  it('does not modify its input', () => {
    const l = lift();
    E.applyResult(result([5, 5, 5, 5, 5]), l, kgPlates);
    expect(l.weight).toBe(60);
  });
});

describe('projection and schedule', () => {
  it('alternates A/B and projects increases', () => {
    const d = defaultData('kg');
    const up = E.project(d.lifts, d.program, 3);
    expect(up.map((u) => u.workout.name)).toEqual(['A', 'B', 'A']);
    const squat = d.lifts.find((l) => l.name === 'Squat')!;
    expect(up.map((u) => u.lifts.find((l) => l.id === squat.id)!.weight)).toEqual([20, 22.5, 25]);
    expect(up[1]!.lifts.find((l) => l.name === 'Deadlift')!.sets).toBe(1);
  });

  it('lists training dates on chosen weekdays', () => {
    const thursday = new Date(2026, 10, 26, 9); // Thu 26 Nov 2026
    const days = E.trainingDates(thursday, [1, 3, 5], 3, true).map((d) => d.getDate());
    expect(days).toEqual([27, 30, 2]);
    expect(E.trainingDates(thursday, [4], 1, false)[0]!.getDate()).toBe(3);
    expect(E.trainingDates(thursday, [4], 1, true)[0]!.getDate()).toBe(26);
  });
});

describe('warmups', () => {
  it('builds the squat warmup', () => {
    const sets = E.warmupSets(lift(), 62.5, 'kg', kgPlates);
    expect(sets.map((s) => s.weight)).toEqual([20, 20, 30, 40, 50]);
    expect(sets.map((s) => s.reps)).toEqual([5, 5, 5, 3, 2]);
  });

  it('skips warmups at or near the bar', () => {
    expect(E.warmupSets(lift(), 20, 'kg', kgPlates)).toEqual([]);
    expect(E.warmupSets(lift(), 22.5, 'kg', kgPlates)).toEqual([]);
  });

  it('keeps jumps small for heavy weights', () => {
    const w = [...E.warmupSets(lift(), 140, 'kg', kgPlates).map((s) => s.weight), 140];
    for (let i = 1; i < w.length; i++) expect(w[i]! - w[i - 1]!).toBeLessThanOrEqual(20);
  });

  it('always climbs and stays at least 5 kg under the work weight', () => {
    for (let work = 20; work <= 250; work += 2.5) {
      const sets = E.warmupSets(lift(), work, 'kg', kgPlates);
      const ramp = sets.slice(2).map((s) => s.weight);
      expect(ramp).toEqual([...ramp].sort((a, b) => a - b));
      for (const s of sets) expect(s.weight).toBeLessThanOrEqual(work - 5 + 0.001);
    }
  });

  it('starts floor lifts at floor height', () => {
    const sets = E.warmupSets({ barWeight: 20, warmupStyle: 'fromFloor' }, 80, 'kg', kgPlates);
    expect(sets[0]!.weight).toBe(40);
  });

  it('works in pounds', () => {
    const sets = E.warmupSets({ barWeight: 45, warmupStyle: 'emptyBar' }, 225, 'lb', UNITS.lb.defaultPlates);
    expect(sets[0]!.weight).toBe(45);
    const all = [...sets.map((s) => s.weight), 225];
    for (let i = 1; i < all.length; i++) expect(all[i]! - all[i - 1]!).toBeLessThanOrEqual(45);
  });
});

describe('breaks', () => {
  it('suggests deloads by time off', () => {
    expect([6, 13, 14, 27, 28, 55, 56, 400].map(E.breakDeloadPercent)).toEqual([0, 0, 10, 10, 20, 20, 30, 30]);
  });
  it('reduces to loadable weight, never below the bar', () => {
    expect(E.reduced(lift(100), 10, kgPlates).weight).toBe(90);
    expect(E.reduced(lift(22.5), 30, kgPlates).weight).toBe(20);
  });
});

describe('plates and numbers', () => {
  it('loads plates per side', () => {
    expect(E.platesPerSide(62.5, 20, kgPlates)).toEqual({ plates: [20, 1.25], remainder: 0 });
    expect(E.platesPerSide(225, 45, UNITS.lb.defaultPlates)).toEqual({ plates: [45, 45], remainder: 0 });
    expect(E.platesPerSide(21, 20, [2.5])).toEqual({ plates: [], remainder: 0.5 });
    expect(E.platesPerSide(20, 20, kgPlates)).toEqual({ plates: [], remainder: 0 });
  });
  it('labels loads', () => {
    expect(E.loadLabel(20, 20, 'kg')).toBe('Empty bar');
    expect(E.loadLabel(62.5, 20, 'kg')).toBe('21.25 kg per side');
  });
  it('prints clean numbers', () => {
    expect([62.5, 60, 21.25, 0.1 + 0.2].map(E.clean)).toEqual(['62.5', '60', '21.25', '0.3']);
  });
  it('parses typed numbers with comma or dot', () => {
    expect(E.parseNumber('62,5')).toBe(62.5);
    expect(E.parseNumber(' 70 ')).toBe(70);
    expect(E.parseNumber('')).toBeNull();
    expect(E.parseNumber('abc')).toBeNull();
  });
  it('estimates one-rep max', () => {
    expect(E.estimatedOneRepMax(60, 5)).toBe(70);
    expect(E.estimatedOneRepMax(100, 1)).toBe(100);
    expect(E.estimatedOneRepMax(100, 0)).toBe(0);
  });
  it('estimates workout length', () => {
    expect(E.estimatedMinutes(11, 180, true)).toBe(45);
    expect(E.estimatedMinutes(0, 180, true)).toBe(0);
  });
});

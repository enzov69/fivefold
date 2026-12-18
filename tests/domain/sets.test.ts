import { describe, expect, it } from 'vitest';
import { applyResult, isSuccess } from '../../src/domain/progression';
import { forgottenWorkout, setSetWeight } from '../../src/domain/session';
import { atWorkWeight, entryVolume, hasSetWeights, normalizeSetWeights, setWeightOf, workSetReps } from '../../src/domain/sets';
import { aLift, anEntry, aSession, KG_PLATES, NOW } from '../helpers/builders';

const HOUR = 3_600_000;

describe('reps above the target', () => {
  it('count as a success and progress the lift', () => {
    const entry = anEntry([5, 7, 5, 8, 5]);
    expect(isSuccess(entry)).toBe(true);
    expect(applyResult(entry, aLift(), KG_PLATES).outcome).toEqual({ kind: 'increased', from: 60, to: 62.5 });
  });

  it('still count as a miss when another set is short', () => {
    expect(isSuccess(anEntry([8, 8, 8, 8, 4]))).toBe(false);
  });
});

describe('per-set weights', () => {
  it('fall back to the work weight', () => {
    const entry = anEntry([5, 5, 5], { setWeights: [null, 50, null] });
    expect([0, 1, 2].map((i) => setWeightOf(entry, i))).toEqual([60, 50, 60]);
    expect(atWorkWeight(entry, 1)).toBe(false);
    expect(hasSetWeights(entry)).toBe(true);
    expect(hasSetWeights(anEntry([5, 5]))).toBe(false);
  });

  it('only count sets at the work weight towards progression', () => {
    // A lighter back-off set with missed reps doesn't spoil a good workout…
    const backOff = anEntry([5, 5, 5, 5, 3], { setWeights: [null, null, null, null, 40] });
    expect(workSetReps(backOff)).toEqual([5, 5, 5, 5]);
    expect(isSuccess(backOff)).toBe(true);
    const result = applyResult(backOff, aLift(), KG_PLATES);
    expect(result.outcome).toEqual({ kind: 'increased', from: 60, to: 62.5 });
    // …and a miss at the work weight is still a miss.
    expect(isSuccess(anEntry([4, 5, 5, 5, 5], { setWeights: [null, null, null, null, 40] }))).toBe(false);
  });

  it('make a workout a miss when no set was at the work weight', () => {
    expect(isSuccess(anEntry([5, 5], { setWeights: [40, 40] }))).toBe(false);
  });

  it('are tidied: one slot per set, null at the work weight, gone when nothing differs', () => {
    expect(normalizeSetWeights(anEntry([5, 5, 5], { setWeights: [60, 50.0000001, 70, 80] }))).toEqual([null, 50, 70]);
    expect(normalizeSetWeights(anEntry([5, 5], { setWeights: [60] }))).toBeUndefined();
    expect(normalizeSetWeights(anEntry([5, 5]))).toBeUndefined();
    expect(normalizeSetWeights(anEntry([5], { setWeights: [1e9] }))).toEqual([5000]);
  });

  it('are set and cleared one set at a time', () => {
    const entry = anEntry([5, null, null]);
    setSetWeight(entry, 2, 50);
    expect(entry.setWeights).toEqual([null, null, 50]);
    setSetWeight(entry, 9, 40); // out of range: ignored
    expect(entry.setWeights).toEqual([null, null, 50]);
    setSetWeight(entry, 2, 60); // same as the work weight
    expect(entry).not.toHaveProperty('setWeights');
  });

  it('give volume as reps × each set’s weight', () => {
    expect(entryVolume(anEntry([5, 5, null, 3], { setWeights: [null, null, null, 40] }))).toBe(5 * 60 + 5 * 60 + 3 * 40);
  });
});

describe('forgotten workouts', () => {
  const logged = (lastSetAt: number | undefined, startedAt = NOW - 5 * HOUR) =>
    aSession({ startedAt, finishedAt: null, lifts: [anEntry([5, 5, null, null, null])], ...(lastSetAt ? { lastSetAt } : {}) });

  it('are left alone while they could still be in progress', () => {
    expect(forgottenWorkout(logged(NOW - HOUR, NOW - 2.9 * HOUR), NOW)).toBeNull();
    expect(forgottenWorkout(logged(NOW - 2 * HOUR), NOW)).toBeNull();
  });

  it('finish as of the last logged set', () => {
    expect(forgottenWorkout(logged(NOW - 4 * HOUR), NOW)).toEqual({ action: 'finish', at: NOW - 4 * HOUR });
  });

  it('are discarded when nothing was logged', () => {
    const empty = aSession({ startedAt: NOW - 3 * HOUR, finishedAt: null, lifts: [anEntry([null, null])] });
    expect(forgottenWorkout(empty, NOW)).toEqual({ action: 'discard' });
  });

  it('use the last rest as the last-set time in older data', () => {
    const old = logged(undefined);
    old.rest = { kind: 'work', startedAt: NOW - 4 * HOUR, duration: 180 };
    expect(forgottenWorkout(old, NOW)).toEqual({ action: 'finish', at: NOW - 4 * HOUR });
    old.rest = null;
    expect(forgottenWorkout(old, NOW)).toEqual({ action: 'finish', at: old.startedAt });
  });
});

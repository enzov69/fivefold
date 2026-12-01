import { describe, expect, it } from 'vitest';
import { defaultData } from '../../src/domain/defaults';
import { applySession, newSession, resizeSets, restAfterSet } from '../../src/domain/session';
import type { RestState } from '../../src/domain/types';
import { aLift, anEntry, aSession, KG_PLATES, NOW } from '../helpers/builders';

const settings = defaultData('kg').settings; // 180 s / 300 s / 90 s

function sessionWith(sets: (number | null)[], rest: RestState | null = null) {
  const entry = anEntry(sets);
  return { session: aSession({ lifts: [entry, anEntry([null], { id: 'e2' })], rest }), entry };
}

describe('newSession', () => {
  it('copies the workout’s lifts with empty sets', () => {
    let n = 0;
    const d = defaultData('kg');
    const workout = d.program.workouts[0];
    if (!workout) throw new Error('no workout');
    const s = newSession(workout, d.lifts, NOW, () => `id${n++}`);
    expect(s.lifts.map((l) => [l.name, l.sets.length, l.weight])).toEqual([
      ['Squat', 5, 20],
      ['Bench Press', 5, 20],
      ['Barbell Row', 5, 30],
    ]);
    expect(s.lifts.every((l) => l.sets.every((r) => r === null))).toBe(true);
    expect(s).toMatchObject({ workoutName: 'Workout A', startedAt: NOW, finishedAt: null, rest: null });
  });
});

describe('restAfterSet', () => {
  it('starts a fresh rest when a set is first logged, longer after a miss', () => {
    const { session, entry } = sessionWith([5, null, null, null, null]);
    expect(restAfterSet(session, entry, null, 5, settings, NOW)).toEqual({ kind: 'work', startedAt: NOW, duration: 180 });
    expect(restAfterSet(session, entry, null, 3, settings, NOW)).toEqual({ kind: 'miss', startedAt: NOW, duration: 300 });
  });

  it('keeps the clock running when a logged set is corrected', () => {
    const running: RestState = { kind: 'work', startedAt: NOW - 30_000, duration: 180 };
    const { session, entry } = sessionWith([4, null, null, null, null], running);
    expect(restAfterSet(session, entry, 5, 4, settings, NOW)).toEqual({ kind: 'miss', startedAt: NOW - 30_000, duration: 300 });
  });

  it('does not restart or delete the rest when a set is cleared or corrected without one', () => {
    const running: RestState = { kind: 'work', startedAt: NOW - 30_000, duration: 180 };
    const { session, entry } = sessionWith([null, null, null, null, null], running);
    expect(restAfterSet(session, entry, 0, null, settings, NOW)).toBe(running);
    const quiet = sessionWith([4, null, null, null, null]);
    expect(restAfterSet(quiet.session, quiet.entry, 5, 4, settings, NOW)).toBeNull();
  });

  it('stops resting once every set is logged', () => {
    const entry = anEntry([5, 5, 5, 5, 5]);
    const session = aSession({ lifts: [entry], rest: { kind: 'work', startedAt: NOW, duration: 180 } });
    expect(restAfterSet(session, entry, null, 5, settings, NOW)).toBeNull();
  });
});

describe('resizeSets', () => {
  it('keeps logged sets when growing or shrinking', () => {
    expect(resizeSets([5, 4], 4)).toEqual([5, 4, null, null]);
    expect(resizeSets([5, 4, 3], 2)).toEqual([5, 4]);
  });
});

describe('applySession', () => {
  it('applies each lift once and reports outcomes in order', () => {
    const squat = aLift({ id: 'l1' });
    const bench = aLift({ id: 'l2', name: 'Bench Press', weight: 40 });
    const session = aSession({
      lifts: [
        anEntry([5, 5, 5, 5, 5], { liftId: 'l1' }),
        anEntry([5, 5, 5, 5, 4], { liftId: 'l2', name: 'Bench Press', weight: 40 }),
        anEntry([1, 1, 1, 1, 1], { liftId: 'l1', id: 'dup' }),
      ],
    });
    const { lifts, outcomes } = applySession([squat, bench], session, KG_PLATES);
    expect(lifts.map((l) => l.weight)).toEqual([62.5, 40]);
    expect(outcomes.map((o) => [o.name, o.outcome.kind])).toEqual([
      ['Squat', 'increased'],
      ['Bench Press', 'missed'],
    ]);
    expect(squat.weight).toBe(60);
  });
});

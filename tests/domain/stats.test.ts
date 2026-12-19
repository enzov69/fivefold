import { describe, expect, it } from 'vitest';
import {
  bestOneRepMax,
  heaviestFullSet,
  liftChange,
  metricSeries,
  movingAverage,
  personalRecords,
  summarizeWorkout,
  workoutResult,
} from '../../src/domain/stats';
import type { Session } from '../../src/domain/types';
import { anEntry, aSession, DAY, NOW } from '../helpers/builders';

const at = (id: string, days: number, lifts: Session['lifts']): Session =>
  aSession({ id, startedAt: NOW - days * DAY, finishedAt: NOW - days * DAY + 3_000_000, lifts });

describe('best sets', () => {
  it('estimate the 1-rep max from the best set at its own weight', () => {
    // 60 × (1 + 5/30) = 70; 50 × (1 + 10/30) ≈ 66.7; 70 × (1 + 3/30) = 77
    expect(bestOneRepMax(anEntry([5, 10, 3], { setWeights: [null, 50, 70] }))).toBe(77);
    expect(bestOneRepMax(anEntry([null, null]))).toBe(0);
  });

  it('find the heaviest set done for the target reps', () => {
    expect(heaviestFullSet(anEntry([5, 5, 3], { setWeights: [null, 65, 80] }))).toBe(65);
    expect(heaviestFullSet(anEntry([4, 4]))).toBe(0);
  });
});

describe('personal records', () => {
  it('need an earlier workout to beat', () => {
    expect(personalRecords([at('a', 3, [anEntry([5, 5, 5, 5, 5])])]).size).toBe(0);
  });

  it('mark a heavier weight for the target reps, or a better 1RM estimate', () => {
    const history = [
      at('a', 6, [anEntry([5, 5, 5, 5, 5])]),
      at('b', 4, [anEntry([5, 5, 5, 5, 5], { weight: 62.5, id: 'e2' })]),
      at('c', 2, [anEntry([5, 5, 5, 5, 5], { weight: 62.5, id: 'e3' })]), // same again: no record
      at('d', 1, [anEntry([8, 5, 5, 5, 5], { weight: 62.5, id: 'e4' })]), // more reps: better 1RM only
    ];
    const prs = personalRecords(history);
    expect(prs.get('a')).toBeUndefined();
    expect(prs.get('b')).toEqual([{ liftId: 'l1', name: 'Squat', oneRepMax: expect.closeTo(72.917, 2), weight: 62.5 }]);
    expect(prs.has('c')).toBe(false);
    expect(prs.get('d')).toEqual([{ liftId: 'l1', name: 'Squat', oneRepMax: expect.closeTo(79.167, 2), weight: null }]);
  });

  it('ignore missed sets for the weight record and skip untouched lifts', () => {
    const history = [
      at('a', 6, [anEntry([5, 5, 5])]),
      at('b', 4, [anEntry([3, 3, 3], { weight: 80 }), anEntry([null], { liftId: 'l2' })]),
    ];
    // 80 × 1.1 = 88 beats 70, so it's a 1RM record but not a weight record.
    expect(personalRecords(history).get('b')).toEqual([{ liftId: 'l1', name: 'Squat', oneRepMax: 88, weight: null }]);
  });
});

describe('workout summary', () => {
  it('numbers the workout and totals time, sets and volume', () => {
    const first = at('a', 6, [anEntry([5, 5, 5, 5, 5])]);
    const second = at('b', 2, [
      anEntry([5, 5, 5, 5, 3], { weight: 62.5, setWeights: [null, null, null, null, 50] }),
      anEntry([null, null], { liftId: 'l2', name: 'Bench' }),
    ]);
    second.outcome = [
      { liftId: 'l1', name: 'Squat', outcome: { kind: 'increased', from: 62.5, to: 65 } },
      { liftId: 'l2', name: 'Bench', outcome: { kind: 'skipped' } },
    ];
    const s = summarizeWorkout(second, [first, second]);
    expect(s.number).toBe(2);
    expect(s.durationMs).toBe(3_000_000);
    expect(s.setsDone).toBe(5);
    expect(s.volume).toBe(4 * 5 * 62.5 + 3 * 50);
    expect(s.changes).toEqual([
      { liftId: 'l1', name: 'Squat', from: 62.5, to: 65, direction: 'up', skipped: false },
      { liftId: 'l2', name: 'Bench', from: 60, to: 60, direction: 'same', skipped: true },
    ]);
    expect(s.records.map((r) => r.liftId)).toEqual(['l1']);
  });

  it('describes each kind of change', () => {
    const o = (outcome: Parameters<typeof liftChange>[0]['outcome']) =>
      liftChange({ liftId: 'x', name: 'X', outcome }, undefined);
    expect(o({ kind: 'held', weight: 60, remaining: 1 })?.direction).toBe('same');
    expect(o({ kind: 'missed', weight: 60, streak: 1, limit: 3 })?.direction).toBe('same');
    expect(o({ kind: 'deloaded', from: 60, to: 52.5, after: 3, deloads: 1, increment: 2.5, step: 2.5 })?.direction).toBe('down');
    expect(o({ kind: 'note', text: 'old' })).toBeNull();
  });
});

describe('progress metrics', () => {
  const dated = (sessionId: string, days: number, entry: Session['lifts'][number]) => ({
    date: NOW - days * DAY,
    sessionId,
    entry,
  });

  it('chart each metric per workout, using each set’s own weight', () => {
    const entries = [
      dated('a', 4, anEntry([5, 5, 5, 5, 5])),
      dated('b', 2, anEntry([5, 5, 5, 5, 3], { weight: 62.5, setWeights: [null, null, null, null, 50] })),
    ];
    expect(metricSeries(entries, 'weight').map((p) => p.v)).toEqual([60, 62.5]);
    expect(metricSeries(entries, 'oneRepMax').map((p) => p.v)).toEqual([70, expect.closeTo(72.917, 2)]);
    // 4 × 5 × 62.5 + 3 × 50 = 1400
    expect(metricSeries(entries, 'volume').map((p) => p.v)).toEqual([1500, 1400]);
    expect(metricSeries(entries, 'reps').map((p) => p.v)).toEqual([25, 23]);
  });

  it('count a lift done twice in one workout together', () => {
    const entries = [dated('a', 1, anEntry([5, 5, 5])), dated('a', 1, anEntry([5, 5], { weight: 40, id: 'e2' }))];
    expect(metricSeries(entries, 'weight')).toEqual([{ t: NOW - DAY, v: 60 }]);
    expect(metricSeries(entries, 'volume')[0]?.v).toBe(1300);
    expect(metricSeries(entries, 'reps')[0]?.v).toBe(25);
  });

  it('average over a trailing 7-day window', () => {
    const points = [
      { t: NOW - 10 * DAY, v: 80 },
      { t: NOW - 6 * DAY, v: 82 },
      { t: NOW - 3 * DAY, v: 81 },
      { t: NOW, v: 79 },
    ];
    expect(movingAverage(points).map((p) => p.v)).toEqual([80, 81, 81.5, expect.closeTo(80.667, 2)]);
    expect(movingAverage([])).toEqual([]);
  });

  it('mark a workout as a success only when every attempted lift made its reps', () => {
    expect(workoutResult(aSession({ lifts: [anEntry([5, 5, 5, 5, 5]), anEntry([null, null])] }))).toBe('success');
    expect(workoutResult(aSession({ lifts: [anEntry([5, 5, 5, 5, 4])] }))).toBe('missed');
    expect(workoutResult(aSession({ lifts: [anEntry([null])] }))).toBe('empty');
  });
});

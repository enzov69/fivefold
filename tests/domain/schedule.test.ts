import { describe, expect, it } from 'vitest';
import { defaultData } from '../../src/domain/defaults';
import { lastEntry, liftEntries, project, upcomingWorkouts } from '../../src/domain/schedule';
import { anEntry, aSession, NOW } from '../helpers/builders';

describe('project', () => {
  it('alternates A/B and projects increases', () => {
    const d = defaultData('kg');
    const up = project(d.lifts, d.program, 3);
    expect(up.map((u) => u.workout.name)).toEqual(['A', 'B', 'A']);
    const squatId = d.lifts.find((l) => l.name === 'Squat')?.id;
    expect(up.map((u) => u.lifts.find((l) => l.id === squatId)?.weight)).toEqual([20, 22.5, 25]);
    expect(up[1]?.lifts.find((l) => l.name === 'Deadlift')?.sets).toBe(1);
  });

  it('starts from the chosen next workout and copes with an out-of-range index', () => {
    const d = defaultData('kg');
    expect(project(d.lifts, { ...d.program, nextIndex: 1 }, 1)[0]?.workout.name).toBe('B');
    expect(project(d.lifts, { ...d.program, nextIndex: 9 }, 1)[0]?.workout.name).toBe('B');
    expect(project(d.lifts, { ...d.program, workouts: [] }, 3)).toEqual([]);
  });
});

describe('upcomingWorkouts', () => {
  it('dates workouts on training days, starting today unless you already trained', () => {
    const d = defaultData('kg'); // Mon, Wed, Fri
    const thursday = NOW; // Thu 26 Nov 2026
    expect(upcomingWorkouts(d, thursday, 3).map((u) => u.date?.getDate())).toEqual([27, 30, 2]);

    const friday = new Date(2026, 10, 27, 18).getTime();
    expect(upcomingWorkouts(d, friday, 1)[0]?.date?.getDate()).toBe(27);
    d.history.push(aSession({ startedAt: new Date(2026, 10, 27, 7).getTime() }));
    expect(upcomingWorkouts(d, friday, 1)[0]?.date?.getDate()).toBe(30);
  });

  it('leaves dates empty without training days', () => {
    const d = defaultData('kg');
    d.program.trainingDays = [];
    expect(upcomingWorkouts(d, NOW, 2).map((u) => u.date)).toEqual([null, null]);
  });
});

describe('lift entries', () => {
  it('lists attempted entries oldest first and finds the last one', () => {
    const d = defaultData('kg');
    d.history.push(
      aSession({ id: 'a', startedAt: 1, lifts: [anEntry([5, 5, 5, 5, 5], { id: 'x', weight: 50 })] }),
      aSession({ id: 'b', startedAt: 2, lifts: [anEntry([null, null, null, null, null], { id: 'y', weight: 55 })] }),
      aSession({ id: 'c', startedAt: 3, lifts: [anEntry([5, 4, null, null, null], { id: 'z', weight: 52.5 })] }),
    );
    expect(liftEntries(d, 'l1').map((e) => [e.sessionId, e.entry.weight])).toEqual([
      ['a', 50],
      ['c', 52.5],
    ]);
    expect(lastEntry(d, 'l1')?.weight).toBe(52.5);
    expect(lastEntry(d, 'other')).toBeUndefined();
  });
});

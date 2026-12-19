import { describe, expect, it } from 'vitest';
import { makeLift } from '../../src/domain/defaults';
import { applySession, restAfterSet, restDuration } from '../../src/domain/session';
import type { AppData, Lift } from '../../src/domain/types';
import { validateData } from '../../src/domain/validate';
import type { Store } from '../../src/state/store';
import { aLift, anEntry, aSession, NOW, roundTrip } from '../helpers/builders';
import { logAll, openStore } from '../helpers/storage';

function liftNamed(store: Store, name: string): Lift {
  const lift = store.data.lifts.find((l) => l.name === name);
  if (!lift) throw new Error(`no ${name}`);
  return lift;
}

function active(store: Store) {
  const a = store.data.active;
  if (!a) throw new Error('no active workout');
  return a;
}

const names = (store: Store) => active(store).lifts.map((e) => e.name);
const templateNames = (store: Store, index = 0) =>
  (store.data.program.workouts[index]?.liftIds ?? []).map((id) => store.lift(id)?.name);
const expectLoadable = (data: AppData) => expect(validateData(roundTrip(data))).toEqual(data);

describe('per-exercise rest times', () => {
  const settings = validateData(roundTrip({ ...baseFile() })).settings;

  it('uses the exercise override, else the Settings default', () => {
    expect(restDuration('work', settings)).toBe(180);
    expect(restDuration('work', settings, { restSuccess: 240 })).toBe(240);
    expect(restDuration('miss', settings, { restSuccess: 240 })).toBe(300);
    expect(restDuration('miss', settings, { restFail: 420 })).toBe(420);
    expect(restDuration('warmup', settings, { restSuccess: 10, restFail: 10 })).toBe(90);
  });

  it('starts the rest with the exercise time when a set is logged', async () => {
    const { store } = await openStore();
    const squat = liftNamed(store, 'Squat');
    store.updateLift({ ...squat, restSuccess: 240, restFail: 480 });
    store.startWorkout();
    store.tapSet(0, 0);
    expect(active(store).rest?.duration).toBe(240);
    store.tapSet(0, 0); // 4 reps: a miss
    expect(active(store).rest).toMatchObject({ kind: 'miss', duration: 480 });
    store.tapSet(1, 0); // bench has no override
    expect(active(store).rest?.duration).toBe(180);
  });

  it('can go back to the default, and be applied to every exercise', async () => {
    const { store } = await openStore();
    const squat = liftNamed(store, 'Squat');
    store.updateLift({ ...squat, restSuccess: 99_999 });
    expect(liftNamed(store, 'Squat').restSuccess).toBe(3600);
    store.applyRestToAllLifts(squat.id);
    expect(store.data.lifts.every((l) => l.restSuccess === 3600 && l.restFail === undefined)).toBe(true);
    store.updateLift({ ...liftNamed(store, 'Squat'), restSuccess: undefined });
    expect(liftNamed(store, 'Squat')).not.toHaveProperty('restSuccess');
    store.applyRestToAllLifts(squat.id);
    expect(store.data.lifts.some((l) => 'restSuccess' in l)).toBe(false);
    expectLoadable(store.data);
  });

  it('reads overrides from a file and leaves them out when absent', () => {
    const file = baseFile();
    (file.lifts[0] as Record<string, unknown>).restSuccess = 200;
    (file.lifts[0] as Record<string, unknown>).restFail = -5;
    const v = validateData(file);
    expect(v.lifts[0]).toMatchObject({ restSuccess: 200, restFail: 0 });
    expect(v.lifts[1]).not.toHaveProperty('restSuccess');
  });

  it('keeps correcting a set with the exercise time', () => {
    const session = aSession({ finishedAt: null, lifts: [anEntry([5, null]), anEntry([null], { id: 'e2' })] });
    const entry = session.lifts[0];
    if (!entry) throw new Error();
    const rest = restAfterSet(session, entry, null, 5, settings, NOW, { restSuccess: 200 });
    expect(rest).toEqual({ kind: 'work', startedAt: NOW, duration: 200 });
  });
});

describe('rest reminder setting', () => {
  it('defaults to a minute and is clamped', async () => {
    const { store } = await openStore();
    expect(store.settings.restReminder).toBe(60);
    store.updateSettings({ restReminder: 30 });
    expect(store.settings.restReminder).toBe(30);
    store.updateSettings({ restReminder: -3 });
    expect(store.settings.restReminder).toBe(0);
    const file = baseFile();
    delete (file.settings as Record<string, unknown>).restReminder;
    expect(validateData(file).settings.restReminder).toBe(60);
  });
});

describe('skipping an exercise', () => {
  it('counts as done for finishing, keeps the weight and records no progress', async () => {
    const { store } = await openStore();
    store.startWorkout();
    logAll(store);
    store.setReps(1, 0, 2); // a missed bench set, then skipped anyway
    store.skipLift(1);
    expect(active(store).lifts[1]?.skipped).toBe(true);
    const bench = liftNamed(store, 'Bench Press');
    expect(store.readyToFinish).toBe(true);
    expect(store.previewFinish().find((p) => p.outcome.name === 'Bench Press')?.outcome.outcome).toEqual({ kind: 'skipped' });
    store.finishWorkout();
    expect(liftNamed(store, 'Bench Press')).toEqual(bench);
    expect(liftNamed(store, 'Squat').weight).toBe(22.5);
    expect(store.lastEntry(bench.id)).toBeUndefined();
    expectLoadable(store.data);
  });

  it('can be undone, keeping the sets logged before', async () => {
    const { store } = await openStore();
    store.startWorkout();
    store.tapSet(0, 0);
    store.skipLift(0);
    expect(store.readyToFinish).toBe(false);
    store.skipLift(0, false);
    expect(active(store).lifts[0]).not.toHaveProperty('skipped');
    expect(active(store).lifts[0]?.sets[0]).toBe(5);
  });

  it('a skipped entry is never counted by progression', () => {
    const lift = aLift({ id: 'l1' });
    const session = aSession({ lifts: [anEntry([5, 5, 5, 5, 5], { skipped: true })] });
    const { lifts, outcomes } = applySession([lift], session, []);
    expect(lifts[0]).toEqual(lift);
    expect(outcomes[0]?.outcome).toEqual({ kind: 'skipped' });
  });
});

describe('replacing an exercise', () => {
  it('today only: the workout uses the new exercise, the program keeps the old', async () => {
    const { store } = await openStore();
    store.startWorkout();
    store.tapSet(1, 0);
    const front = makeLift({ name: 'Front Squat', weight: 40, increment: 2.5, barWeight: 20, sets: 3, reps: 5 });
    store.replaceLift(1, front, 'today');
    expect(names(store)).toEqual(['Squat', 'Front Squat', 'Barbell Row']);
    expect(active(store).lifts[1]).toMatchObject({ weight: 40, targetReps: 5, sets: [null, null, null], warmupsDone: [] });
    expect(templateNames(store)).toEqual(['Squat', 'Bench Press', 'Barbell Row']);
    logAll(store);
    store.finishWorkout();
    expect(liftNamed(store, 'Front Squat').weight).toBe(42.5);
    expect(liftNamed(store, 'Bench Press').weight).toBe(20);
    expectLoadable(store.data);
  });

  it('also in the program: the workout template swaps it too', async () => {
    const { store } = await openStore();
    store.startWorkout();
    const ohp = liftNamed(store, 'Overhead Press');
    store.replaceLift(1, ohp, 'program');
    expect(names(store)).toEqual(['Squat', 'Overhead Press', 'Barbell Row']);
    expect(templateNames(store)).toEqual(['Squat', 'Overhead Press', 'Barbell Row']);
    expect(store.data.lifts.filter((l) => l.name === 'Overhead Press')).toHaveLength(1);
  });

  it('refuses an exercise already in today’s workout', async () => {
    const { store } = await openStore();
    store.startWorkout();
    store.replaceLift(1, liftNamed(store, 'Squat'), 'program');
    expect(names(store)).toEqual(['Squat', 'Bench Press', 'Barbell Row']);
  });
});

describe('adding an exercise', () => {
  it('today only, with progression when finished', async () => {
    const { store } = await openStore();
    store.startWorkout();
    store.addLiftToWorkout(makeLift({ name: 'Chin-up', weight: 0, increment: 2.5, barWeight: 0, sets: 3, reps: 8 }));
    expect(names(store)).toEqual(['Squat', 'Bench Press', 'Barbell Row', 'Chin-up']);
    expect(templateNames(store)).toEqual(['Squat', 'Bench Press', 'Barbell Row']);
    expect(store.readyToFinish).toBe(false);
    logAll(store);
    store.finishWorkout();
    expect(liftNamed(store, 'Chin-up').weight).toBe(2.5);
  });

  it('also in the program, once only', async () => {
    const { store } = await openStore();
    store.startWorkout();
    const deadlift = liftNamed(store, 'Deadlift');
    store.addLiftToWorkout(deadlift, 'program');
    store.addLiftToWorkout(deadlift, 'program');
    expect(names(store)).toEqual(['Squat', 'Bench Press', 'Barbell Row', 'Deadlift']);
    expect(templateNames(store)).toEqual(['Squat', 'Bench Press', 'Barbell Row', 'Deadlift']);
  });

  it('does nothing without a workout', async () => {
    const { store } = await openStore();
    store.addLiftToWorkout(liftNamed(store, 'Deadlift'), 'program');
    store.replaceLift(0, liftNamed(store, 'Deadlift'));
    store.skipLift(0);
    expect(store.data.active).toBeNull();
    expect(templateNames(store)).toEqual(['Squat', 'Bench Press', 'Barbell Row']);
  });
});

function baseFile() {
  const lifts = [aLift({ id: 'l1' }), aLift({ id: 'l2', name: 'Bench Press' })];
  return roundTrip({
    schemaVersion: 3,
    settings: {
      unit: 'kg',
      restSuccess: 180,
      restFail: 300,
      restWarmup: 90,
      restReminder: 60,
      warmupsEnabled: true,
      keepScreenOn: true,
      sounds: true,
      plates: [20, 10, 5, 2.5, 1.25],
      lastExportAt: null,
    },
    lifts,
    program: { name: 'P', workouts: [{ id: 'w1', name: 'A', liftIds: ['l1', 'l2'] }], trainingDays: [1], nextIndex: 0 },
    history: [],
    active: null,
    bodyWeights: [],
    breakPromptHandledFor: null,
    savedAt: 0,
  }) as { settings: Record<string, unknown>; lifts: unknown[] } & Record<string, unknown>;
}

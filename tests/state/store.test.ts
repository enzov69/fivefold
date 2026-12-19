import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { Repository, STORAGE_KEYS } from '../../src/data/repository';
import { defaultData } from '../../src/domain/defaults';
import { LIMITS } from '../../src/domain/limits';
import type { AppData, Lift } from '../../src/domain/types';
import { validateData } from '../../src/domain/validate';
import { Store } from '../../src/state/store';
import { DAY, roundTrip, sampleData } from '../helpers/builders';
import { logAll, MemoryStorage, openStore, testEnv, unavailableIDB, writePrimary } from '../helpers/storage';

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

/** Whatever the store holds must survive a save and load unchanged. */
function expectLoadable(data: AppData) {
  expect(validateData(roundTrip(data))).toEqual(data);
}

describe('workout flow', () => {
  it('runs a full workout, progresses, and survives a reload', async () => {
    const { store, env } = await openStore();
    store.startWorkout();
    expect(store.workoutOpen).toBe(true);
    logAll(store);
    expect(active(store).rest).toBeNull();
    expect(store.readyToFinish).toBe(true);
    store.finishWorkout();
    expect(store.summary?.outcome).toHaveLength(3);
    expect(store.workoutOpen).toBe(true);
    expect(store.data.history).toHaveLength(1);
    expect(store.data.program.nextIndex).toBe(1);
    expect(liftNamed(store, 'Squat').weight).toBe(22.5);
    store.closeWorkout();
    expect(store.summary).toBeNull();
    await store.flush();
    const reloaded = await Store.open(new Repository(env.idb, env.local));
    expect(reloaded.data.history).toHaveLength(1);
    expect(reloaded.workoutOpen).toBe(false);
  });

  it('reopens straight into a workout in progress', async () => {
    const { store, env } = await openStore();
    store.startWorkout();
    store.tapSet(0, 0);
    await store.flush();
    const again = await Store.open(new Repository(env.idb, env.local), () => env.clock.now);
    expect(again.workoutOpen).toBe(true);
    expect(again.data.active?.lifts[0]?.sets[0]).toBe(5);
  });

  it('times rests: full sets, misses, corrections and stops', async () => {
    const { store, env } = await openStore();
    store.startWorkout();
    store.tapSet(0, 0);
    expect(active(store).rest).toEqual({ kind: 'work', startedAt: env.clock.now, duration: 180 });
    const started = env.clock.now;
    env.clock.now += 60_000;
    store.tapSet(0, 0); // 5 → 4: a correction keeps the clock
    expect(active(store).rest).toEqual({ kind: 'miss', startedAt: started, duration: 300 });
    store.extendRest();
    expect(active(store).rest?.duration).toBe(330);
    store.tapSet(0, 0); // 4 → 3: still the same rest
    expect(active(store).rest?.startedAt).toBe(started);
    store.tapSet(0, 1); // a newly logged set starts a new rest
    expect(active(store).rest?.startedAt).toBe(env.clock.now);
    store.stopRest();
    expect(active(store).rest).toBeNull();
  });

  it('keeps the rest when a set is cleared by mistake', async () => {
    const { store } = await openStore();
    store.startWorkout();
    store.tapSet(0, 0);
    const rest = active(store).rest;
    store.setReps(0, 0, null);
    expect(active(store).lifts[0]?.sets[0]).toBeNull();
    expect(active(store).rest).toEqual(rest);
  });

  it('logs an exact rep count from the picker', async () => {
    const { store } = await openStore();
    store.startWorkout();
    store.setReps(0, 2, 3);
    expect(active(store).lifts[0]?.sets).toEqual([null, null, 3, null, null]);
    expect(active(store).rest?.kind).toBe('miss');
    store.setReps(0, 2, 999);
    expect(active(store).lifts[0]?.sets[2]).toBe(LIMITS.loggedReps.max);
    store.setReps(0, 9, 5);
    store.setReps(9, 0, 5);
    expect(
      active(store)
        .lifts.flatMap((l) => l.sets)
        .filter((r) => r !== null),
    ).toHaveLength(1);
  });

  it('starts the warmup rest only when the last warmup is ticked', async () => {
    const { store } = await openStore();
    store.startWorkout();
    store.toggleWarmup(0, 0, 2);
    expect(active(store).rest).toBeNull();
    store.toggleWarmup(0, 1, 2);
    expect(active(store).rest).toMatchObject({ kind: 'warmup', duration: 90 });
    store.toggleWarmup(0, 1, 2);
    expect(active(store).lifts[0]?.warmupsDone).toEqual([0]);
  });

  it('updates the open workout when an exercise is edited, resetting its warmups', async () => {
    const { store } = await openStore();
    store.startWorkout();
    store.toggleWarmup(0, 0, 3);
    store.tapSet(0, 0);
    const squat = liftNamed(store, 'Squat');
    store.updateLift({ ...squat, weight: 40, sets: 3, reps: 3 });
    expect(active(store).lifts[0]).toMatchObject({ weight: 40, targetReps: 3, sets: [5, null, null], warmupsDone: [] });
  });

  it('previews what finishing early does', async () => {
    const { store } = await openStore();
    store.startWorkout();
    store.tapSet(0, 0);
    expect(store.readyToFinish).toBe(false);
    const preview = store.previewFinish();
    expect(preview.map((p) => [p.outcome.name, p.outcome.outcome.kind, p.unlogged])).toEqual([
      ['Squat', 'missed', 4],
      ['Bench Press', 'skipped', 5],
      ['Barbell Row', 'skipped', 5],
    ]);
  });

  it('discards a workout without changing weights', async () => {
    const { store } = await openStore();
    const before = store.data.lifts.map((l) => l.weight);
    store.startWorkout();
    logAll(store);
    store.discardWorkout();
    expect(store.data.active).toBeNull();
    expect(store.workoutOpen).toBe(false);
    expect(store.data.history).toHaveLength(0);
    expect(store.data.lifts.map((l) => l.weight)).toEqual(before);
  });

  it('adds 30 s from now when the rest is already over', async () => {
    const { store, env } = await openStore();
    store.startWorkout();
    store.tapSet(0, 0); // 3:00 rest
    env.clock.now += 200_000; // 20 s past the end
    store.extendRest();
    expect(active(store).rest?.duration).toBe(230);
  });

  it('ignores workout actions when no workout is open', async () => {
    const { store } = await openStore();
    const before = store.data;
    store.tapSet(0, 0);
    store.stopRest();
    store.extendRest();
    store.setNote('x');
    store.finishWorkout();
    expect(store.data).toBe(before);
  });
});

describe('history', () => {
  it('edits and deletes past workouts', async () => {
    const { store } = await openStore();
    store.startWorkout();
    logAll(store);
    store.finishWorkout();
    const session = store.data.history[0];
    if (!session) throw new Error('no session');
    store.updateSession({ ...session, note: 'y'.repeat(5000) });
    expect(store.data.history[0]?.note).toHaveLength(LIMITS.textLength);
    expect(store.lastEntry(liftNamed(store, 'Squat').id)?.weight).toBe(20);
    expect(store.entries(liftNamed(store, 'Squat').id)).toHaveLength(1);
    store.deleteSession(session.id);
    expect(store.data.history).toHaveLength(0);
  });
});

describe('breaks and reminders', () => {
  it('offers a deload after a week off, and applies or dismisses it', async () => {
    const { store, env } = await openStore();
    store.updateLift({ ...liftNamed(store, 'Squat'), weight: 100 });
    store.startWorkout();
    store.finishWorkout();
    env.clock.now += 6 * DAY;
    expect(store.breakInfo).toBeNull();
    env.clock.now += 1 * DAY;
    expect(store.breakInfo).toEqual({ daysOff: 7, percent: 5 });
    env.clock.now += 13 * DAY;
    expect(store.breakInfo).toEqual({ daysOff: 20, percent: 10 });
    store.applyBreakDeload(10);
    expect(liftNamed(store, 'Squat').weight).toBe(90);
    expect(store.breakInfo).toBeNull();
  });

  it('can dismiss the break prompt', async () => {
    const { store, env } = await openStore();
    store.startWorkout();
    store.finishWorkout();
    env.clock.now += 30 * DAY;
    store.dismissBreakPrompt();
    expect(store.breakInfo).toBeNull();
  });

  it('reminds to export after 3 workouts, and again after 2 weeks', async () => {
    const { store, env } = await openStore();
    for (let i = 0; i < 3; i++) {
      store.startWorkout();
      logAll(store);
      store.finishWorkout();
    }
    expect(store.needsExportReminder).toBe(true);
    store.markExported();
    expect(store.needsExportReminder).toBe(false);
    env.clock.now += 15 * DAY;
    expect(store.needsExportReminder).toBe(true);
  });
});

describe('program editing', () => {
  it('adds, moves, removes and resets', async () => {
    const { store } = await openStore();
    store.addWorkout();
    expect(store.data.program.workouts.map((w) => w.name)).toEqual(['A', 'B', 'C']);
    store.moveLift(0, 0, 1);
    expect(store.lift(store.data.program.workouts[0]?.liftIds[1] ?? '')?.name).toBe('Squat');
    store.removeLift(0, 0);
    expect(store.data.program.workouts[0]?.liftIds).toHaveLength(2);
    store.deleteWorkout(2);
    store.toggleTrainingDay(1);
    expect(store.data.program.trainingDays).toEqual([3, 5]);
    store.resetProgram();
    expect(store.data.program.workouts[0]?.liftIds).toHaveLength(3);
  });

  it('ignores out-of-range positions instead of editing the wrong item', async () => {
    const { store } = await openStore();
    const before = store.data;
    store.removeLift(0, -1);
    store.removeLift(0, 99);
    store.moveLift(0, -1, 1);
    store.moveLift(0, 2, 1);
    store.deleteWorkout(-1);
    store.setNextWorkout(-1);
    store.setNextWorkout(1.5);
    store.toggleTrainingDay(7);
    expect(store.data).toBe(before);
  });

  it('adds an existing exercise without duplicating it, and a new one', async () => {
    const { store } = await openStore();
    const squat = liftNamed(store, 'Squat');
    const count = store.data.lifts.length;
    store.addLift(squat, 1);
    expect(store.data.lifts).toHaveLength(count);
    expect(store.data.program.workouts[1]?.liftIds.filter((id) => id === squat.id)).toHaveLength(2);
    store.addLift({ ...squat, id: 'chin', name: 'Chin-up', weight: 0, barWeight: 0 }, 0);
    expect(store.data.lifts).toHaveLength(count + 1);
  });

  it('caps workouts and exercises per workout', async () => {
    const { store } = await openStore();
    for (let i = 0; i < 40; i++) store.addWorkout();
    expect(store.data.program.workouts).toHaveLength(LIMITS.workouts);
    const squat = liftNamed(store, 'Squat');
    for (let i = 0; i < 30; i++) store.addLift(squat, 0);
    expect(store.data.program.workouts[0]?.liftIds).toHaveLength(LIMITS.liftsPerWorkout);
  });

  it('keeps the next workout when an earlier one is deleted', async () => {
    const { store } = await openStore();
    store.addWorkout();
    store.setNextWorkout(2);
    const nextId = store.data.program.workouts[2]?.id;
    store.deleteWorkout(0);
    expect(store.data.program.workouts[store.data.program.nextIndex]?.id).toBe(nextId);
  });

  it('reset keeps exercise ids so history lines up, and refuses mid-workout', async () => {
    const { store } = await openStore();
    const squatId = liftNamed(store, 'Squat').id;
    store.startWorkout();
    store.resetProgram();
    expect(store.data.active).not.toBeNull();
    store.discardWorkout();
    store.resetProgram();
    expect(liftNamed(store, 'Squat').id).toBe(squatId);
    expect(store.data.program.workouts[0]?.liftIds).toContain(squatId);
  });

  it('clamps edited exercise settings to the allowed ranges', async () => {
    const { store } = await openStore();
    const squat = liftNamed(store, 'Squat');
    store.updateLift({ ...squat, name: '   ', sets: 99, reps: 0, weight: -5, deloadPercent: 90, incrementEvery: 0 });
    expect(liftNamed(store, 'Squat')).toMatchObject({ sets: 10, reps: 1, weight: 0, deloadPercent: 50, incrementEvery: 1 });
  });
});

describe('body weight and settings', () => {
  it('logs body weight within range only', async () => {
    const { store } = await openStore();
    expect(store.logBodyWeight(80.25)).toBe(true);
    expect(store.logBodyWeight(0)).toBe(false);
    expect(store.logBodyWeight(LIMITS.bodyWeight.max + 1)).toBe(false);
    expect(store.logBodyWeight(Number.NaN)).toBe(false);
    expect(store.data.bodyWeights.map((b) => b.weight)).toEqual([80.25]);
    store.deleteBodyWeight(store.data.bodyWeights[0]?.id ?? '');
    expect(store.data.bodyWeights).toEqual([]);
  });

  it('cleans up settings', async () => {
    const { store } = await openStore();
    store.updateSettings({ restSuccess: 99_999, plates: [5, 20, 5, 0, 1.25] });
    expect(store.settings.restSuccess).toBe(LIMITS.restSeconds.max);
    expect(store.settings.plates).toEqual([20, 5, 1.25]);
  });
});

describe('units', () => {
  it('converts the program to standard pound weights', async () => {
    const { store } = await openStore();
    store.changeUnit('lb');
    expect(liftNamed(store, 'Squat')).toMatchObject({ barWeight: 45, increment: 5, weight: 45 });
    expect(liftNamed(store, 'Deadlift').increment).toBe(10);
    expect(store.settings.plates).toContain(45);
  });

  it('never converts an increment to zero', async () => {
    const { store } = await openStore();
    store.updateLift({ ...liftNamed(store, 'Squat'), increment: 1 });
    store.changeUnit('lb');
    expect(liftNamed(store, 'Squat').increment).toBeGreaterThan(0);
  });

  it('converts history, results and body weight without drift when switching back and forth', async () => {
    const env = testEnv();
    const data = sampleData('lb');
    const entry = data.history[0]?.lifts[0];
    if (entry) entry.weight = 105;
    const first = data.history[0];
    if (first) first.outcome = [{ liftId: 'x', name: 'Squat', outcome: { kind: 'increased', from: 100, to: 105 } }];
    await env.repository.save(data);
    const { store } = await openStore(env);
    for (let i = 0; i < 5; i++) {
      store.changeUnit('kg');
      store.changeUnit('lb');
    }
    expect(store.data.history[0]?.lifts[0]?.weight).toBeCloseTo(105, 4);
    expect(store.data.history[0]?.outcome?.[0]?.outcome).toMatchObject({
      from: expect.closeTo(100, 4),
      to: expect.closeTo(105, 4),
    });
    expect(store.data.bodyWeights[0]?.weight).toBeCloseTo(74.6, 4);
  });

  it('switching to kg and straight back keeps every standard pound weight', async () => {
    const env = testEnv();
    await env.repository.save(defaultData('lb'));
    const { store } = await openStore(env);
    const weights = [45, 65, 95, 115, 135, 155, 185, 205, 225, 275, 315, 405];
    for (const weight of weights) {
      store.updateLift({ ...liftNamed(store, 'Squat'), weight });
      store.updateSettings({ plates: [45, 25, 10, 5, 2.5, 1.25] });
      store.startWorkout();
      store.changeUnit('kg');
      store.changeUnit('lb');
      expect(liftNamed(store, 'Squat').weight, `${weight} lb`).toBe(weight);
      expect(active(store).lifts[0]?.weight).toBe(weight);
      expect(store.settings.plates).toEqual([45, 25, 10, 5, 2.5, 1.25]);
      store.discardWorkout();
    }
  });

  it('switching to lb and straight back keeps every standard kilogram weight', async () => {
    const { store } = await openStore();
    for (const weight of [20, 40, 60, 62.5, 80, 100, 102.5, 142.5, 180]) {
      store.updateLift({ ...liftNamed(store, 'Deadlift'), weight, increment: 2.5 });
      store.changeUnit('lb');
      store.changeUnit('kg');
      expect(liftNamed(store, 'Deadlift'), `${weight} kg`).toMatchObject({ weight, increment: 2.5, barWeight: 20 });
    }
  });

  it('converts a lift changed after the switch as usual', async () => {
    const { store } = await openStore();
    store.changeUnit('lb');
    store.updateLift({ ...liftNamed(store, 'Squat'), weight: 135 });
    store.changeUnit('kg');
    expect(liftNamed(store, 'Squat').weight).toBe(60);
    expect(liftNamed(store, 'Bench Press').weight).toBe(20);
  });

  it('keeps today’s weights in step with the program when switching mid-workout', async () => {
    const { store } = await openStore();
    store.startWorkout();
    store.changeUnit('lb');
    expect(active(store).lifts[0]?.weight).toBe(liftNamed(store, 'Squat').weight);
  });
});

describe('screen', () => {
  it('stays on for the whole workout, minimised or not', async () => {
    const { store } = await openStore();
    expect(store.keepScreenAwake).toBe(false);
    store.startWorkout();
    expect(store.keepScreenAwake).toBe(true);
    store.closeWorkout();
    expect(store.workoutOpen).toBe(false);
    expect(store.keepScreenAwake).toBe(true);
    store.updateSettings({ keepScreenOn: false });
    expect(store.keepScreenAwake).toBe(false);
    store.updateSettings({ keepScreenOn: true });
    store.startWorkout();
    logAll(store);
    store.finishWorkout();
    expect(store.keepScreenAwake).toBe(false);
  });
});

describe('saving', () => {
  it('only ever holds data that loads back unchanged', async () => {
    const { store } = await openStore();
    expectLoadable(store.data);
    store.updateLift({ ...liftNamed(store, 'Squat'), weight: 1e9, sets: 51, name: 'x'.repeat(500) });
    for (let i = 0; i < 40; i++) store.addWorkout();
    store.logBodyWeight(4999);
    store.changeUnit('lb');
    store.startWorkout();
    store.tapSet(0, 0);
    for (let i = 0; i < 200; i++) store.extendRest(30);
    store.setNote('n'.repeat(5000));
    expectLoadable(store.data);
    store.finishWorkout();
    store.changeUnit('kg');
    expectLoadable(store.data);
  });

  it('backs up the previous save before the first change of a day', async () => {
    const { store, env } = await openStore();
    store.startWorkout();
    logAll(store);
    store.finishWorkout();
    await store.flush();
    env.clock.now += DAY;
    store.setProgramName('Changed');
    await store.flush();
    const [backup] = await store.listBackups();
    expect(backup?.workouts).toBe(1);
    const copy = await env.repository.readBackup(backup?.key ?? '');
    expect(copy?.program.name).not.toBe('Changed');
  });

  it('writes the second copy as soon as it is asked to save (the app being hidden)', async () => {
    const { store, env } = await openStore();
    await store.flush();
    store.startWorkout();
    store.tapSet(0, 0);
    void store.flush(); // what hiding the app does; there may be no later chance to finish
    const mirror = JSON.parse(env.local.getItem(STORAGE_KEYS.mirror) ?? 'null') as AppData;
    expect(mirror.active?.lifts[0]?.sets[0]).toBe(5);
    await store.flush();
  });

  it('keeps saving while a daily backup hangs', async () => {
    const { store, env } = await openStore();
    env.repository.makeDailyBackup = () => new Promise<void>(() => undefined);
    env.clock.now += DAY;
    store.setProgramName('First');
    await store.flush();
    store.setProgramName('Second');
    await store.flush();
    const reloaded = await new Repository(env.idb, new MemoryStorage()).load();
    expect(reloaded.data?.program.name).toBe('Second');
  });

  it('writes the recovered copy back, so recovery happens once', async () => {
    const env = testEnv();
    await env.repository.save(sampleData());
    await writePrimary(env.idb, { junk: true });
    const first = await Store.open(new Repository(env.idb, env.local));
    expect(first.notice?.level).toBe('recovery');
    const second = await Store.open(new Repository(env.idb, env.local));
    expect(second.notice).toBeNull();
    expect(second.data.history).toHaveLength(1);
  });

  it('shows the recovery notice rather than the limited-storage one', async () => {
    const local = new MemoryStorage();
    local.setItem(STORAGE_KEYS.mirror, '{ broken');
    const store = await Store.open(new Repository(unavailableIDB(), local));
    expect(store.notice?.level).toBe('recovery');
  });

  it('reports a failed save and retries on the next one', async () => {
    const local = new MemoryStorage();
    const repository = new Repository(unavailableIDB(), local);
    const store = await Store.open(repository);
    expect(store.notice?.level).toBe('info');
    local.broken = true;
    store.setProgramName('A');
    await store.flush();
    expect(store.notice?.level).toBe('error');
    local.broken = false;
    await store.flush();
    expect(JSON.parse(local.getItem(STORAGE_KEYS.mirror) ?? '{}').program.name).toBe('A');
  });
});

describe('restore', () => {
  it('keeps a copy of the current data before restoring', async () => {
    const { store } = await openStore();
    store.startWorkout();
    logAll(store);
    store.finishWorkout();
    const other = structuredClone(store.data);
    other.history = [];
    await store.restore(other);
    expect(store.data.history).toHaveLength(0);
    const list = await store.listBackups();
    expect(list.some((b) => b.kind === 'before-restore' && b.workouts === 1)).toBe(true);
    const point = list.find((b) => b.kind === 'before-restore');
    expect(await store.restoreBackup(point?.key ?? '')).toBe(true);
    expect(store.data.history).toHaveLength(1);
  });

  it('restores where IndexedDB is unavailable', async () => {
    const local = new MemoryStorage();
    const store = await Store.open(new Repository(unavailableIDB(), local));
    await store.restore(sampleData());
    expect(store.data.history).toHaveLength(1);
  });

  it('rejects, and changes nothing, when the restored data cannot be saved', async () => {
    const local = new MemoryStorage();
    const store = await Store.open(new Repository(unavailableIDB(), local));
    const before = store.data;
    local.broken = true;
    await expect(store.restore(sampleData())).rejects.toThrow();
    expect(store.data).toBe(before);
  });

  it('saves the previous data again after a failed restore, so it is what loads next time', async () => {
    const { store, env } = await openStore();
    store.setProgramName('Mine');
    await store.flush();
    const realSave = env.repository.save.bind(env.repository);
    // The restored data reaches storage, but the save still reports a failure.
    env.repository.save = async (data) => {
      env.repository.save = realSave;
      await realSave(data);
      throw new Error('Save was interrupted.');
    };
    const incoming = sampleData();
    incoming.program.name = 'Restored';
    await expect(store.restore(incoming)).rejects.toThrow();
    expect(store.data.program.name).toBe('Mine');
    await store.flush();
    const reopened = await Store.open(new Repository(env.idb, env.local));
    expect(reopened.data.program.name).toBe('Mine');
  });

  it('closes an open workout screen', async () => {
    const { store } = await openStore();
    store.startWorkout();
    await store.restore(sampleData());
    expect(store.workoutOpen).toBe(false);
    expect(store.data.active).toBeNull();
  });

  it('returns false for a backup that cannot be read', async () => {
    const { store } = await openStore();
    expect(await store.restoreBackup('missing')).toBe(false);
  });
});

describe('opening', () => {
  it('starts fresh data on first launch and saves it', async () => {
    const idb = new IDBFactory();
    const local = new MemoryStorage();
    const store = await Store.open(new Repository(idb, local));
    expect(store.data.lifts).toHaveLength(5);
    expect(local.getItem(STORAGE_KEYS.mirror)).not.toBeNull();
  });
});

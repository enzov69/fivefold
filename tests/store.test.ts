import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { Store } from '../src/store';
import { Storage } from '../src/storage';

class MemoryStorage implements globalThis.Storage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

async function makeStore(start = Date.UTC(2026, 10, 26, 8)) {
  let t = start;
  const clock = { now: () => t, advance: (ms: number) => { t += ms; } };
  const storage = new Storage(new IDBFactory(), new MemoryStorage());
  const store = await Store.open(storage, clock.now);
  return { store, storage, clock };
}

function logAll(store: Store) {
  store.data.active!.lifts.forEach((l, e) => l.sets.forEach((_, s) => store.tapSet(e, s)));
}

describe('workout flow', () => {
  it('runs a full workout and progresses', async () => {
    const { store, storage } = await makeStore();
    store.startWorkout();
    expect(store.workoutOpen).toBe(true);
    logAll(store);
    expect(store.data.active!.rest).toBeNull();
    const lines = store.finishWorkout();
    expect(lines).toHaveLength(3);
    expect(store.data.history).toHaveLength(1);
    expect(store.data.program.nextIndex).toBe(1);
    expect(store.lift(store.data.lifts.find((l) => l.name === 'Squat')!.id)!.weight).toBe(22.5);
    await store.flush();
    const reloaded = await Store.open(storage);
    expect(reloaded.data.history).toHaveLength(1);
  });

  it('starts the right rest after each set', async () => {
    const { store } = await makeStore();
    store.startWorkout();
    store.tapSet(0, 0);
    expect(store.data.active!.rest!.duration).toBe(180);
    store.tapSet(0, 0);
    expect(store.data.active!.rest!.duration).toBe(300);
    store.extendRest();
    expect(store.data.active!.rest!.duration).toBe(330);
    store.stopRest();
    expect(store.data.active!.rest).toBeNull();
  });

  it('keeps an open workout through a reload', async () => {
    const { store, storage } = await makeStore();
    store.startWorkout();
    store.tapSet(0, 0);
    await store.flush();
    const again = await Store.open(storage);
    expect(again.data.active!.lifts[0]!.sets[0]).toBe(5);
  });

  it('updates the open workout when a weight is edited', async () => {
    const { store } = await makeStore();
    store.startWorkout();
    const id = store.data.active!.lifts[0]!.liftId;
    store.updateLift({ ...store.lift(id)!, weight: 40, sets: 3 });
    expect(store.data.active!.lifts[0]!.weight).toBe(40);
    expect(store.data.active!.lifts[0]!.sets).toHaveLength(3);
  });

  it('starts warmup rest only when the last warmup is ticked', async () => {
    const { store } = await makeStore();
    store.startWorkout();
    store.toggleWarmup(0, 0, 2);
    expect(store.data.active!.rest).toBeNull();
    store.toggleWarmup(0, 1, 2);
    expect(store.data.active!.rest!.duration).toBe(90);
  });

  it('discards a workout without changing weights', async () => {
    const { store } = await makeStore();
    const before = store.data.lifts.map((l) => l.weight);
    store.startWorkout();
    logAll(store);
    store.discardWorkout();
    expect(store.data.active).toBeNull();
    expect(store.data.history).toHaveLength(0);
    expect(store.data.lifts.map((l) => l.weight)).toEqual(before);
  });
});

describe('breaks and reminders', () => {
  it('offers a deload after two weeks off and applies it', async () => {
    const { store, clock } = await makeStore();
    store.updateLift({ ...store.data.lifts[0]!, weight: 100 });
    store.startWorkout();
    store.finishWorkout();
    clock.advance(20 * 86_400_000);
    expect(store.breakInfo).toEqual({ daysOff: 20, percent: 10 });
    const squat = store.data.lifts[0]!;
    store.applyBreakDeload(10);
    expect(store.lift(squat.id)!.weight).toBe(90);
    expect(store.breakInfo).toBeNull();
  });

  it('reminds to export after 3 workouts', async () => {
    const { store } = await makeStore();
    for (let i = 0; i < 3; i++) { store.startWorkout(); logAll(store); store.finishWorkout(); }
    expect(store.needsExportReminder).toBe(true);
    store.markExported();
    expect(store.needsExportReminder).toBe(false);
  });
});

describe('units and restore', () => {
  it('converts to pounds', async () => {
    const { store } = await makeStore();
    store.changeUnit('lb');
    const squat = store.data.lifts.find((l) => l.name === 'Squat')!;
    expect([squat.barWeight, squat.increment, squat.weight]).toEqual([45, 5, 45]);
    expect(store.data.lifts.find((l) => l.name === 'Deadlift')!.increment).toBe(10);
    expect(store.data.settings.plates).toContain(45);
  });

  it('keeps a copy before restoring', async () => {
    const { store, storage } = await makeStore();
    store.startWorkout(); logAll(store); store.finishWorkout();
    const other = structuredClone(store.data);
    other.history = [];
    await store.restore(other);
    expect(store.data.history).toHaveLength(0);
    const list = await storage.listBackups();
    expect(list.some((b) => b.kind === 'before-restore' && b.workouts === 1)).toBe(true);
  });

  it('edits the program', async () => {
    const { store } = await makeStore();
    store.addWorkout();
    expect(store.data.program.workouts.map((w) => w.name)).toEqual(['A', 'B', 'C']);
    store.moveLift(0, 0, 1);
    expect(store.data.lifts.find((l) => l.id === store.data.program.workouts[0]!.liftIds[1])!.name).toBe('Squat');
    store.removeLift(0, 0);
    expect(store.data.program.workouts[0]!.liftIds).toHaveLength(2);
    store.deleteWorkout(2);
    store.toggleTrainingDay(1);
    expect(store.data.program.trainingDays).toEqual([3, 5]);
    store.resetProgram();
    expect(store.data.program.workouts[0]!.liftIds).toHaveLength(3);
  });
});

describe('review fixes', () => {
  it('loads the newer copy when the database write did not land', async () => {
    const idb = new IDBFactory();
    const local = new MemoryStorage();
    const storage = new Storage(idb, local);
    const store = await Store.open(storage);
    store.startWorkout();
    await store.flush();
    // Simulate the app being killed after the mirror write but before the database write.
    const newer = structuredClone(store.data);
    newer.active!.lifts[0]!.sets = [5, 5, 5, 5, 5];
    newer.savedAt = store.data.savedAt + Date.now() + 10_000;
    local.setItem('fivefold-data', JSON.stringify(newer));
    const reopened = await Store.open(new Storage(idb, local));
    expect(reopened.data.active!.lifts[0]!.sets).toEqual([5, 5, 5, 5, 5]);
  });

  it('resetting keeps exercise ids so history still lines up, and refuses mid-workout', async () => {
    const { store } = await makeStore();
    const squatId = store.data.lifts.find((l) => l.name === 'Squat')!.id;
    store.startWorkout();
    store.resetProgram();
    expect(store.data.active).not.toBeNull();
    store.discardWorkout();
    store.resetProgram();
    expect(store.data.lifts.find((l) => l.name === 'Squat')!.id).toBe(squatId);
    expect(store.data.program.workouts[0]!.liftIds).toContain(squatId);
  });

  it('never converts an increment to zero', async () => {
    const { store } = await makeStore();
    const squat = store.data.lifts.find((l) => l.name === 'Squat')!;
    store.updateLift({ ...squat, increment: 1 });
    store.changeUnit('lb');
    expect(store.lift(squat.id)!.increment).toBeGreaterThan(0);
  });

  it('keeps the next workout when an earlier one is deleted', async () => {
    const { store } = await makeStore();
    store.addWorkout(); // C
    store.setNextWorkout(2);
    const nextId = store.data.program.workouts[2]!.id;
    store.deleteWorkout(0);
    expect(store.data.program.workouts[store.data.program.nextIndex]!.id).toBe(nextId);
  });

  it('caps workouts and rest so saved data always loads again', async () => {
    const { store, storage } = await makeStore();
    for (let i = 0; i < 40; i++) store.addWorkout();
    store.startWorkout();
    store.tapSet(0, 0);
    for (let i = 0; i < 200; i++) store.extendRest(30);
    await store.flush();
    const loaded = await storage.load();
    expect(loaded.problem).toBeNull();
    expect(loaded.data!.program.workouts.length).toBeLessThanOrEqual(26);
  });

  it('correcting a set keeps the rest clock running', async () => {
    const { store, clock } = await makeStore();
    store.startWorkout();
    store.tapSet(0, 0);
    const started = store.data.active!.rest!.startedAt;
    clock.advance(60_000);
    store.tapSet(0, 0); // 5 -> 4
    expect(store.data.active!.rest!.startedAt).toBe(started);
    expect(store.data.active!.rest!.duration).toBe(300);
  });
});

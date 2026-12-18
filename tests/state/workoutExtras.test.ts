import { describe, expect, it } from 'vitest';
import { Repository } from '../../src/data/repository';
import type { AppData, Lift } from '../../src/domain/types';
import { validateData } from '../../src/domain/validate';
import { Store } from '../../src/state/store';
import { roundTrip } from '../helpers/builders';
import { logAll, openStore, testEnv } from '../helpers/storage';

const HOUR = 3_600_000;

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

const expectLoadable = (data: AppData) => expect(validateData(roundTrip(data))).toEqual(data);

describe('extra reps and per-set weights', () => {
  it('logs more reps than the target and still progresses', async () => {
    const { store } = await openStore();
    store.startWorkout();
    logAll(store);
    store.setReps(0, 4, 8);
    expect(active(store).lifts[0]?.sets).toEqual([5, 5, 5, 5, 8]);
    store.finishWorkout();
    expect(liftNamed(store, 'Squat').weight).toBe(22.5);
    expect(store.data.history[0]?.lifts[0]?.sets[4]).toBe(8);
  });

  it('gives one set its own weight; progression ignores it and uses the work weight', async () => {
    const { store } = await openStore();
    store.startWorkout();
    store.setSetWeight(0, 4, 15);
    expect(active(store).lifts[0]?.setWeights).toEqual([null, null, null, null, 15]);
    logAll(store);
    store.setReps(0, 4, 2); // a missed back-off set
    store.setSetWeight(9, 0, 15); // no such exercise: ignored
    expectLoadable(store.data);
    store.finishWorkout();
    expect(liftNamed(store, 'Squat').weight).toBe(22.5);
    expect(store.data.history[0]?.lifts[0]?.setWeights).toEqual([null, null, null, null, 15]);
  });

  it('puts a set back at the work weight, and clamps silly weights', async () => {
    const { store } = await openStore();
    store.startWorkout();
    store.setSetWeight(0, 1, 30);
    store.setSetWeight(0, 1, null);
    expect(active(store).lifts[0]).not.toHaveProperty('setWeights');
    store.setSetWeight(0, 1, -10);
    expect(active(store).lifts[0]?.setWeights?.[1]).toBe(0);
    store.setSetWeight(0, 1, 20); // same as the work weight
    expect(active(store).lifts[0]).not.toHaveProperty('setWeights');
  });

  it('records when a set was last logged', async () => {
    const { store, env } = await openStore();
    store.startWorkout();
    expect(active(store)).not.toHaveProperty('lastSetAt');
    env.clock.now += 60_000;
    store.tapSet(0, 0);
    expect(active(store).lastSetAt).toBe(env.clock.now);
  });

  it('converts per-set weights with the unit', async () => {
    const { store } = await openStore();
    store.startWorkout();
    store.setSetWeight(0, 4, 15);
    logAll(store);
    store.finishWorkout();
    store.startWorkout();
    store.setSetWeight(0, 4, 15);
    store.changeUnit('lb');
    expect(store.data.history[0]?.lifts[0]?.setWeights?.[4]).toBeCloseTo(33.069, 2);
    expect(active(store).lifts[0]?.setWeights?.[4]).toBe(35);
    store.changeUnit('kg');
    expect(store.data.history[0]?.lifts[0]?.setWeights?.[4]).toBeCloseTo(15, 4);
    expectLoadable(store.data);
  });
});

describe('forgotten workouts', () => {
  async function leftOpen(log: (store: Store) => void, hoursLater: number) {
    const env = testEnv();
    const { store } = await openStore(env);
    store.startWorkout();
    log(store);
    await store.flush();
    env.clock.now += hoursLater * HOUR;
    const reopened = await Store.open(new Repository(env.idb, env.local), () => env.clock.now);
    return { reopened, env, startedAt: store.data.active?.startedAt ?? 0 };
  }

  it('are finished as of the last set, with progression and a notice', async () => {
    const { reopened, startedAt } = await leftOpen((s) => logAll(s), 5);
    expect(reopened.data.active).toBeNull();
    expect(reopened.workoutOpen).toBe(false);
    expect(reopened.summary).toBeNull();
    const done = reopened.data.history[0];
    expect(done?.finishedAt).toBe(startedAt);
    expect(done?.outcome).toHaveLength(3);
    expect(liftNamed(reopened, 'Squat').weight).toBe(22.5);
    expect(reopened.data.program.nextIndex).toBe(1);
    expect(reopened.notice?.text).toMatch(/Workout A was still open, so Fivefold finished it as of your last set/);
    await reopened.flush();
  });

  it('are discarded when nothing was logged', async () => {
    const { reopened } = await leftOpen(() => undefined, 3);
    expect(reopened.data.active).toBeNull();
    expect(reopened.data.history).toHaveLength(0);
    expect(liftNamed(reopened, 'Squat').weight).toBe(20);
    expect(reopened.notice?.text).toMatch(/no sets logged, so Fivefold closed it/);
  });

  it('are kept while a set was logged in the last 3 hours', async () => {
    const env = testEnv();
    const { store } = await openStore(env);
    store.startWorkout();
    env.clock.now += 2 * HOUR;
    store.tapSet(0, 0);
    await store.flush();
    env.clock.now += 2 * HOUR;
    const reopened = await Store.open(new Repository(env.idb, env.local), () => env.clock.now);
    expect(reopened.data.active).not.toBeNull();
    expect(reopened.workoutOpen).toBe(true);
    expect(reopened.notice).toBeNull();
  });
});

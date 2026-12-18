import { describe, expect, it } from 'vitest';
import { Repository } from '../../src/data/repository';
import type { Lift } from '../../src/domain/types';
import { Store } from '../../src/state/store';
import { DAY, NOW, sampleData } from '../helpers/builders';
import { logAll, openStore, testEnv } from '../helpers/storage';

function liftNamed(store: Store, name: string): Lift {
  const lift = store.data.lifts.find((l) => l.name === name);
  if (!lift) throw new Error(`no ${name}`);
  return lift;
}

describe('first-run setup', () => {
  it('shows on a new install and is remembered once done', async () => {
    const { store, env } = await openStore();
    expect(store.needsSetup).toBe(true);
    store.completeSetup();
    expect(store.needsSetup).toBe(false);
    await store.flush();
    const again = await Store.open(new Repository(env.idb, env.local), () => env.clock.now);
    expect(again.needsSetup).toBe(false);
  });

  it('never shows for data saved before setup existed, or once there is history', async () => {
    const env = testEnv();
    await env.repository.save({ ...sampleData(), history: [] });
    const { store } = await openStore(env);
    expect(store.data.setupDone).toBeUndefined();
    expect(store.needsSetup).toBe(false);

    const fresh = await openStore();
    fresh.store.startWorkout();
    expect(fresh.store.needsSetup).toBe(false);
    logAll(fresh.store);
    fresh.store.finishWorkout();
    fresh.store.restartSetup();
    expect(fresh.store.needsSetup).toBe(false);
  });

  it('applies units, bar, starting weights and training days', async () => {
    const { store } = await openStore();
    const squat = liftNamed(store, 'Squat').id;
    store.completeSetup({ unit: 'lb', barWeight: 35, weights: { [squat]: 135 }, trainingDays: [2, 4, 4, 9] });
    expect(store.unit).toBe('lb');
    expect(liftNamed(store, 'Squat')).toMatchObject({ weight: 135, barWeight: 35 });
    expect(liftNamed(store, 'Bench Press')).toMatchObject({ weight: 35, barWeight: 35 });
    expect(liftNamed(store, 'Deadlift').weight).toBe(95);
    expect(store.data.program.trainingDays).toEqual([2, 4]);
    expect(store.data.setupDone).toBe(true);
  });

  it('never starts a lift below its bar', async () => {
    const { store } = await openStore();
    const bench = liftNamed(store, 'Bench Press').id;
    store.completeSetup({ weights: { [bench]: 5 } });
    expect(liftNamed(store, 'Bench Press').weight).toBe(20);
  });

  it('can be run again before the first workout', async () => {
    const { store } = await openStore();
    store.completeSetup();
    store.restartSetup();
    expect(store.needsSetup).toBe(true);
  });
});

describe('planning the next workout', () => {
  it('adjusts weights for the program and an open workout', async () => {
    const { store } = await openStore();
    store.completeSetup();
    const squat = liftNamed(store, 'Squat').id;
    store.setLiftWeights({ [squat]: 62.5, nope: 10 });
    expect(liftNamed(store, 'Squat').weight).toBe(62.5);
    store.startWorkout();
    store.setLiftWeights({ [squat]: 65 });
    expect(store.data.active?.lifts.find((l) => l.liftId === squat)?.weight).toBe(65);
  });

  it('moves the next workout to another day and clears it after training', async () => {
    const { store, env } = await openStore();
    store.completeSetup();
    store.moveNextWorkout(NOW + 2 * DAY); // Saturday
    expect(store.upcoming(1)[0]?.date?.getDate()).toBe(28);
    store.moveNextWorkout(NOW - DAY); // refused: in the past
    store.moveNextWorkout(NOW + 30 * DAY); // refused: too far ahead
    expect(store.upcoming(1)[0]?.date?.getDate()).toBe(28);

    env.clock.now += 2 * DAY;
    store.startWorkout();
    logAll(store);
    store.finishWorkout();
    expect(store.data.program.nextDate).toBeUndefined();
  });

  it('goes back to the schedule', async () => {
    const { store } = await openStore();
    store.moveNextWorkout(NOW + 2 * DAY);
    store.moveNextWorkout(null);
    expect(store.data.program.nextDate).toBeUndefined();
    expect(store.upcoming(1)[0]?.date?.getDate()).toBe(27);
  });
});

describe('welcome back preview', () => {
  it('previews each program lift before and after the deload', async () => {
    const { store, env } = await openStore();
    store.updateLift({ ...liftNamed(store, 'Squat'), weight: 100 });
    store.startWorkout();
    store.finishWorkout();
    env.clock.now += 10 * DAY;
    expect(store.breakInfo).toEqual({ daysOff: 10, percent: 5 });
    const preview = store.previewBreakDeload(10);
    expect(preview.map((p) => p.name)).toEqual(['Squat', 'Bench Press', 'Barbell Row', 'Overhead Press', 'Deadlift']);
    expect(preview[0]).toMatchObject({ from: 100, to: 90 });
    expect(preview[1]).toMatchObject({ from: 20, to: 20 });
    store.applyBreakDeload(10);
    expect(liftNamed(store, 'Squat').weight).toBe(90);
  });
});

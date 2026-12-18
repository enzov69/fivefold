import { describe, expect, it } from 'vitest';
import { defaultData } from '../../src/domain/defaults';
import { movedNextDate, upcomingWorkouts } from '../../src/domain/schedule';
import { barChoices, beginnerStart, START_PERCENT, startFromSet, startFromWeight } from '../../src/domain/setup';
import { validateData } from '../../src/domain/validate';
import { startOfDay } from '../../src/lib/dates';
import { aSession, DAY, KG_PLATES, LB_PLATES, NOW, roundTrip } from '../helpers/builders';

describe('starting weights from a recent set', () => {
  it('starts at about 55% of the estimated 1-rep max, rounded down to a loadable weight', () => {
    expect(START_PERCENT).toBeGreaterThanOrEqual(50);
    expect(START_PERCENT).toBeLessThanOrEqual(60);
    // 100 × 5 → e1RM 116.67 → 55% = 64.2 → 62.5 kg with 1.25 kg plates.
    expect(startFromSet(100, 5, 20, KG_PLATES)).toBe(62.5);
    // A single: 1RM is the weight itself. 140 × 55% = 77 → 77.5 isn't below, so 75.
    expect(startFromSet(140, 1, 20, KG_PLATES)).toBe(75);
    // 225 lb × 5 → 262.5 → 144.4 → 140 lb with 2.5 lb plates (5 lb steps).
    expect(startFromSet(225, 5, 45, LB_PLATES)).toBe(140);
  });

  it('never goes below the bar and refuses sets it cannot use', () => {
    expect(startFromSet(20, 5, 20, KG_PLATES)).toBe(20);
    expect(startFromSet(0, 5, 20, KG_PLATES)).toBeNull();
    expect(startFromSet(100, 0, 20, KG_PLATES)).toBeNull();
    expect(startFromSet(100, 13, 20, KG_PLATES)).toBeNull();
    expect(startFromSet(100, 2.5, 20, KG_PLATES)).toBeNull();
    expect(startFromSet(Number.NaN, 5, 20, KG_PLATES)).toBeNull();
  });

  it('rounds a typed starting weight down to a loadable weight, at least the bar', () => {
    expect(startFromWeight(61, 20, KG_PLATES)).toBe(60);
    expect(startFromWeight(10, 20, KG_PLATES)).toBe(20);
    expect(startFromWeight(-5, 20, KG_PLATES)).toBeNull();
    expect(startFromWeight(1e9, 20, KG_PLATES)).toBeLessThanOrEqual(5000);
  });

  it('starts beginners at the bar, rows and deadlifts a little heavier', () => {
    const lifts = defaultData('kg').lifts;
    const start = (name: string, bar: number) => {
      const lift = lifts.find((l) => l.name === name);
      if (!lift) throw new Error(name);
      return beginnerStart(lift, 'kg', bar);
    };
    expect([start('Squat', 15), start('Barbell Row', 15), start('Deadlift', 15)]).toEqual([15, 30, 40]);
    expect(beginnerStart({ name: 'Deadlift', warmupStyle: 'fromFloor' }, 'lb', 45)).toBe(95);
    expect(barChoices('kg')).toContain(20);
    expect(barChoices('lb')).toContain(45);
  });
});

describe('moving the next workout', () => {
  it('dates the next workout on the moved day and the rest on training days after it', () => {
    const d = defaultData('kg'); // Mon, Wed, Fri; NOW is Thu 26 Nov
    d.program.nextDate = new Date(2026, 10, 28).getTime(); // Saturday
    expect(upcomingWorkouts(d, NOW, 3).map((u) => u.date?.getDate())).toEqual([28, 30, 2]);
  });

  it('ignores a moved day that has passed', () => {
    const d = defaultData('kg');
    d.program.nextDate = startOfDay(new Date(NOW - 2 * DAY)).getTime();
    expect(movedNextDate(d.program, NOW)).toBeNull();
    expect(upcomingWorkouts(d, NOW, 1)[0]?.date?.getDate()).toBe(27);
  });

  it('keeps a moved day today even after training today', () => {
    const d = defaultData('kg');
    d.program.nextDate = startOfDay(new Date(NOW)).getTime();
    d.history.push(aSession({ startedAt: NOW - 3_600_000 }));
    expect(upcomingWorkouts(d, NOW, 1)[0]?.date?.getDate()).toBe(26);
  });
});

describe('validating the setup and planning fields', () => {
  it('keeps setupDone and nextDate, and reads data without them unchanged', () => {
    const d = { ...defaultData('kg'), setupDone: false };
    d.program.nextDate = NOW;
    const back = validateData(roundTrip(d));
    expect(back.setupDone).toBe(false);
    expect(back.program.nextDate).toBe(NOW);

    const old = validateData(roundTrip(defaultData('kg')));
    expect('setupDone' in old).toBe(false);
    expect('nextDate' in old.program).toBe(false);
  });

  it('drops unusable values instead of refusing the file', () => {
    const raw = roundTrip({ ...defaultData('kg'), setupDone: 'yes' }) as unknown as Record<string, unknown>;
    (raw.program as Record<string, unknown>).nextDate = 'tomorrow';
    const back = validateData(raw);
    expect('setupDone' in back).toBe(false);
    expect('nextDate' in back.program).toBe(false);
    const negative = roundTrip(defaultData('kg')) as unknown as Record<string, unknown>;
    (negative.program as Record<string, unknown>).nextDate = -1;
    expect('nextDate' in validateData(negative).program).toBe(false);
  });
});

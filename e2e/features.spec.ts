import { defaultData } from '../src/domain/defaults';
import type { AppData } from '../src/domain/types';
import { type App, expect, test } from './fixtures';

const HOUR = 3_600_000;

/** Default data with workout A left open `hoursAgo` hours ago; squat sets logged as given. */
function leftOpen(hoursAgo: number, squatSets: (number | null)[], lastSetHoursAgo?: number): AppData {
  const d = defaultData('kg');
  const workout = d.program.workouts[0];
  if (!workout) throw new Error('default data changed');
  const now = Date.now();
  d.active = {
    id: 'open',
    workoutId: workout.id,
    workoutName: 'Workout A',
    startedAt: now - hoursAgo * HOUR,
    finishedAt: null,
    lifts: workout.liftIds.map((liftId, j) => ({
      id: `e${j}`,
      liftId,
      name: d.lifts.find((l) => l.id === liftId)?.name ?? '',
      weight: d.lifts.find((l) => l.id === liftId)?.weight ?? 20,
      targetReps: 5,
      sets: j === 0 ? squatSets : [null, null, null, null, null],
      warmupsDone: [],
    })),
    note: '',
    rest: null,
    outcome: null,
    ...(lastSetHoursAgo === undefined ? {} : { lastSetAt: now - lastSetHoursAgo * HOUR }),
  };
  return d;
}

async function pickReps(app: App, set: string, reps: number) {
  await app.longPress(app.button(set));
  await app.page
    .getByRole('dialog')
    .getByRole('button', { name: `${reps} reps`, exact: true })
    .click();
}

test('log more reps than planned; it still counts as a full set', async ({ app, page }) => {
  await app.open();
  await app.startWorkout();
  await app.longPress(app.button('Squat set 1 of 5: not logged'));
  const sheet = page.getByRole('dialog', { name: 'Squat, set 1' });
  await expect(sheet.getByRole('button', { name: '10 reps', exact: true })).toBeVisible();
  await expect(sheet.getByRole('button', { name: '11 reps', exact: true })).toHaveCount(0);
  await sheet.getByRole('button', { name: '8 reps', exact: true }).click();
  await expect(app.button('Squat set 1 of 5: 8 of 5 reps')).toBeVisible();
  await app.completeAllSets();
  await app.button('Finish workout').click();
  await expect(page.getByRole('listitem', { name: 'Squat' })).toContainText('20 → 22.5 kg');
  await app.button('Done').click();
  await app.tab('History');
  await expect(page.getByText(/Squat\s*8 5 5 5 5|8 5 5 5 5/).first()).toBeVisible();
});

test('give one set its own weight for a back-off set', async ({ app, page }) => {
  await app.open();
  await app.startWorkout();
  await app.longPress(app.button('Squat set 5 of 5: not logged'));
  const sheet = page.getByRole('dialog', { name: 'Squat, set 5' });
  await expect(sheet.getByText('work weight')).toBeVisible();
  await sheet.getByRole('button', { name: 'Lighter by 2.5 kg' }).click();
  await sheet.getByRole('button', { name: 'Lighter by 2.5 kg' }).click();
  await expect(sheet.getByText('15 kg')).toBeVisible();
  await expect(sheet.getByText('this set only')).toBeVisible();
  await sheet.getByRole('button', { name: 'Done' }).click();
  const backOff = app.button('Squat set 5 of 5 at 15 kg: not logged');
  await expect(backOff).toBeVisible();
  await expect(page.locator('.set-weight-label', { hasText: '15' })).toBeVisible();

  // The back-off set misses reps, but progression only counts the work sets.
  await pickReps(app, 'Squat set 5 of 5 at 15 kg: not logged', 3);
  await app.completeAllSets();
  const saved = await app.savedData((d) => d.active?.lifts[0]?.sets.every((r) => r !== null) === true);
  expect(saved.active?.lifts[0]?.setWeights).toEqual([null, null, null, null, 15]);
  expect(saved.schemaVersion).toBe(3);
  await app.button('Finish workout').click();
  await expect(page.getByRole('listitem', { name: 'Squat' })).toContainText('Up');
  await app.button('Done').click();

  await app.tab('History');
  await page.getByRole('button', { name: /Workout A/ }).click();
  await expect(app.button('Squat set 5 of 5 at 15 kg: 3 of 5 reps')).toBeVisible();
});

test('the finish summary shows stats, weight changes and new records, and shares as text', async ({ app, page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { shared: ShareData[] };
    w.shared = [];
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        w.shared.push(data);
      },
    });
  });
  await app.open();
  await app.startWorkout('A');
  await app.completeAllSets();
  await app.finishWorkout();
  await app.startWorkout('B');
  await app.completeAllSets();
  await app.button('Finish workout').click();

  const summary = page.getByRole('dialog', { name: 'Workout saved' });
  await expect(summary.getByText('Workout #2 · Workout B')).toBeVisible();
  await expect(summary.getByText('Sets')).toBeVisible();
  await expect(summary.locator('.summary-stats dd').nth(1)).toHaveText('11');
  // 22.5×25 + 20×25 + 40×5
  await expect(summary.locator('.summary-stats dd').nth(2)).toHaveText(/1,?263 kg/);
  const squat = summary.getByRole('listitem', { name: 'Squat' });
  await expect(squat).toContainText('22.5 → 25 kg');
  await expect(squat.getByRole('img', { name: 'New personal record' })).toBeVisible();
  await expect(summary.getByRole('listitem', { name: 'Overhead Press' }).getByRole('img')).toHaveCount(0);
  await expect(summary.getByRole('region', { name: 'New personal records' })).toContainText('Squat: heaviest full set 22.5 kg');

  await summary.getByRole('button', { name: 'Share' }).click();
  const shared = await page.waitForFunction(() => (window as unknown as { shared: ShareData[] }).shared[0]?.text ?? false);
  const text = (await shared.jsonValue()) as string;
  expect(text).toContain('Workout #2 (Workout B)');
  expect(text).toContain('Squat: 22.5 → 25 kg next time ★');
  await app.button('Done').click();

  // Records are marked in History…
  await app.tab('History');
  const rows = page.getByRole('button', { name: /Workout B/ });
  await expect(rows.getByRole('img', { name: 'Personal record' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /Workout A/ }).getByRole('img', { name: 'Personal record' })).toHaveCount(0);
  // …and in the exercise's history table.
  await app.tab('Progress');
  await app.button('Squat').click();
  await page.getByRole('group').getByRole('button', { name: 'History' }).click();
  await expect(page.getByRole('table').getByRole('img', { name: 'Personal record' })).toHaveCount(1);
});

test('sharing falls back to copying the summary', async ({ app, page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { copied: string | null };
    w.copied = null;
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          w.copied = text;
        },
      },
    });
  });
  await app.open();
  await app.startWorkout();
  await app.completeAllSets();
  await app.button('Finish workout').click();
  await app.button('Share').click();
  await expect(page.getByRole('status').filter({ hasText: 'Summary copied' })).toBeVisible();
  const copied = await page.evaluate(() => (window as unknown as { copied: string | null }).copied);
  expect(copied).toContain('Workout #1 (Workout A)');
});

test('a workout left open for hours is finished as of the last set', async ({ app, page }) => {
  await app.open({ seed: leftOpen(5, [5, 5, 5, 5, 5], 4) });
  await expect(page.getByText(/Workout A was still open, so Fivefold finished it as of your last set/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Workout A' })).toHaveCount(0);
  await expect(app.button('Start workout B')).toBeVisible();
  const saved = await app.savedData((d) => d.active === null && d.history.length === 1);
  expect(saved.history[0]?.finishedAt).toBe(saved.history[0]?.lastSetAt);
  expect(saved.lifts.find((l) => l.name === 'Squat')?.weight).toBe(22.5);
});

test('an empty workout left open for hours is closed', async ({ app, page }) => {
  await app.open({ seed: leftOpen(4, [null, null, null, null, null]) });
  await expect(page.getByText(/no sets logged, so Fivefold closed it/)).toBeVisible();
  await expect(app.button('Start workout A')).toBeVisible();
  const saved = await app.savedData((d) => d.active === null);
  expect(saved.history).toHaveLength(0);
});

test('a workout in progress within 3 hours is kept', async ({ app, page }) => {
  await app.open({ seed: leftOpen(4, [5, null, null, null, null], 1) });
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible();
});

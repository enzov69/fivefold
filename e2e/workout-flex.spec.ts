import { defaultData } from '../src/domain/defaults';
import type { AppData } from '../src/domain/types';
import { expect, test } from './fixtures';

/** Default program with working weights heavy enough for warmups. */
function heavier(): AppData {
  const d = defaultData('kg');
  const weights: Record<string, number> = { Squat: 100, 'Bench Press': 60, 'Barbell Row': 60 };
  for (const l of d.lifts) l.weight = weights[l.name] ?? l.weight;
  return d;
}

const templateA = (d: AppData) => (d.program.workouts[0]?.liftIds ?? []).map((id) => d.lifts.find((l) => l.id === id)?.name);

test('replace an exercise for today only', async ({ app, page }) => {
  await app.open();
  await app.startWorkout();
  await app.button('Bench Press options').click();
  await page
    .getByRole('dialog', { name: 'Bench Press' })
    .getByRole('button', { name: /Replace exercise/ })
    .click();
  await expect(page.getByRole('heading', { name: 'Replace Bench Press' })).toBeVisible();
  await expect(app.button('Today only')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Overhead Press.*Use$/ }).click();
  await expect(page.getByRole('region', { name: 'Overhead Press', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Bench Press', exact: true })).toHaveCount(0);
  await app.completeAllSets();
  await app.finishWorkout();
  const saved = await app.savedData((d) => d.history.length === 1);
  expect(templateA(saved)).toEqual(['Squat', 'Bench Press', 'Barbell Row']);
  expect(saved.lifts.find((l) => l.name === 'Overhead Press')?.weight).toBe(22.5);
  expect(saved.lifts.find((l) => l.name === 'Bench Press')?.weight).toBe(20);
});

test('skip an exercise, undo, skip again: its weight stays', async ({ app, page }) => {
  await app.open();
  await app.startWorkout();
  await app.button('Barbell Row options').click();
  await app.button(/^Skip today/).click();
  const row = page.getByRole('region', { name: 'Barbell Row', exact: true });
  await expect(row.getByText('Skipped')).toBeVisible();
  await expect(row.getByRole('button', { name: /set 1 of 5/ })).toHaveCount(0);
  await row.getByRole('button', { name: 'Undo' }).click();
  await expect(app.button('Barbell Row set 1 of 5: not logged')).toBeVisible();
  await app.button('Barbell Row options').click();
  await app.button(/^Skip today/).click();
  await app.completeAllSets();
  await expect(app.button('Finish workout')).toHaveClass(/primary/);
  await app.button('Finish workout').click();
  await expect(page.getByRole('listitem', { name: 'Barbell Row' })).toContainText(/skipped/i);
  await app.button('Done').click();
  const saved = await app.savedData((d) => d.history.length === 1);
  expect(saved.lifts.find((l) => l.name === 'Barbell Row')?.weight).toBe(30);
  expect(saved.lifts.find((l) => l.name === 'Squat')?.weight).toBe(22.5);
});

test('add a new exercise to the workout and the program', async ({ app, page }) => {
  await app.open();
  await app.startWorkout();
  await app.button('Add exercise').click();
  await expect(page.getByRole('heading', { name: 'Add exercise' })).toBeVisible();
  await app.button('Also in Workout A').click();
  await page.getByPlaceholder('e.g. Chin-up').fill('Chin-up');
  await app.button('Add Chin-up').click();
  const chin = page.getByRole('region', { name: 'Chin-up', exact: true });
  await expect(chin).toBeVisible();
  await expect(chin.getByRole('button', { name: /Chin-up set 1 of 5/ })).toBeVisible();
  const saved = await app.savedData((d) => (d.program.workouts[0]?.liftIds.length ?? 0) === 4);
  expect(templateA(saved)).toEqual(['Squat', 'Bench Press', 'Barbell Row', 'Chin-up']);
});

test('warmups tick off inline above the work sets and fold away when done', async ({ app, page }) => {
  await app.open({ seed: heavier() });
  await app.startWorkout();
  const toggle = page.getByRole('button', { name: /^Squat warmup, 0 of \d+ done$/ });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const squat = page.getByRole('region', { name: 'Squat', exact: true });
  const rows = squat.locator('.warmup-row');
  const count = await rows.count();
  expect(count).toBeGreaterThanOrEqual(3);
  for (let i = 0; i < count; i++) await rows.nth(i).click();
  const done = page.getByRole('button', { name: `Squat warmup, ${count} of ${count} done` });
  await expect(done).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText(/Warmup rest/)).toBeVisible();
  // The Warmup tab shows the same ticks.
  await app.button('Warmup').click();
  await expect(page.getByRole('region', { name: 'Squat warmup' }).locator('[aria-pressed="true"]')).toHaveCount(count);
});

test('an exercise can have its own rest times', async ({ app, page }) => {
  await app.open();
  await app.startWorkout();
  await page.getByRole('button', { name: /^Squat 5×5/ }).click();
  await app.button('Increase Rest after a good set').click();
  await expect(page.getByText('Use default (3:00)')).toBeVisible();
  await app.button('Done').click();
  await app.button('Squat set 1 of 5: not logged').click();
  await expect(page.getByRole('timer')).toContainText('Total 3:15');
  await app.button('Bench Press set 1 of 5: not logged').click();
  await expect(page.getByRole('timer')).toContainText('Total 3:00');

  await page.getByRole('button', { name: /^Squat 5×5/ }).click();
  await app.button('Apply to all exercises').click();
  await app
    .dialog(/every exercise/)
    .getByRole('button', { name: 'Apply to all' })
    .click();
  const saved = await app.savedData((d) => d.lifts.every((l) => l.restSuccess === 195));
  expect(saved.lifts.every((l) => l.restFail === undefined)).toBe(true);
  await app.button('Use default (3:00)').click();
  await expect(page.getByText('Default from Settings').first()).toBeVisible();
});

test('the get-ready beep can be moved or turned off', async ({ app, page }) => {
  await app.open();
  await app.tab('Settings');
  const select = page.getByRole('combobox', { name: 'Get-ready beep' });
  await expect(select).toHaveValue('60');
  await select.selectOption({ label: '30 s before' });
  await expect(page.getByText(/A short beep plays 30 s before/)).toBeVisible();
  await select.selectOption({ label: 'Off' });
  await expect(page.getByText(/No early beep plays/)).toBeVisible();
  await app.savedData((d) => d.settings.restReminder === 0);
});

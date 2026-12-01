import { expect, test } from './fixtures';
import { withHistory } from './seed';

test('correct a past workout', async ({ app, page }) => {
  await app.open({ seed: withHistory(3) });
  await app.tab('History');
  await expect(page.getByText('3 workouts logged')).toBeVisible();
  await page.getByRole('button', { name: /Felt strong/ }).click();
  await app.button(/^Squat set 5 of 5: 5 of 5 reps/).click();
  await expect(app.button('Squat set 5 of 5: 4 of 5 reps')).toBeVisible();
  const weight = page.getByLabel('Squat weight (kg)');
  await weight.fill('27.5');
  await weight.press('Enter');
  const saved = await app.savedData((d) => d.history.at(-1)?.lifts[0]?.weight === 27.5);
  expect(saved.history.at(-1)?.lifts[0]?.sets).toEqual([5, 5, 5, 5, 4]);
});

test('delete a past workout', async ({ app, page }) => {
  await app.open({ seed: withHistory(2) });
  await app.tab('History');
  await page.getByRole('button', { name: /Felt strong/ }).click();
  await app.button('Delete workout').click();
  await app.dialog('Delete this workout?').getByRole('button', { name: 'Delete workout' }).click();
  await expect(page.getByText('1 workout logged')).toBeVisible();
});

test('log body weight, with a clear error for nonsense', async ({ app, page }) => {
  await app.open({ seed: withHistory(2) });
  await app.tab('Progress');
  await app.button('Log weight').click();
  const dialog = app.dialog('Log body weight');
  const field = dialog.getByLabel('Body weight (kg)');
  await field.fill('0');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByRole('alert')).toHaveText(/between 1 and 5000 kg/);
  await field.fill('81,5');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toHaveCount(0);
  await app.button('All entries ›').click();
  await expect(page.getByText('81.5 kg')).toBeVisible();
});

test('charts show each lift with round axis values', async ({ app, page }) => {
  await app.open({ seed: withHistory(6) });
  await app.tab('Progress');
  await expect(page.getByRole('img', { name: /^Squat work weight: 6 entries/ })).toBeVisible();
  await expect(page.getByText('Current squat, bench and deadlift total')).toBeVisible();
  await app.button('Squat').click();
  await page.getByRole('group').getByRole('button', { name: 'History' }).click();
  await expect(page.getByRole('cell', { name: /all reps/ }).first()).toBeAttached();
});

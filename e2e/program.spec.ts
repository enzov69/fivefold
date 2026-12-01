import { expect, test } from './fixtures';

test('add an exercise to a workout', async ({ app, page }) => {
  await app.open();
  await app.tab('Program');
  await page.getByRole('button', { name: 'Add exercise' }).first().click();
  await page.getByRole('combobox', { name: 'Name' }).fill('Chin-up');
  await app.button('Add Chin-up').click();
  await expect(page.getByRole('button', { name: /^Chin-up/ })).toBeVisible();
  await app.tab('Today');
  await expect(page.getByText('Chin-up').first()).toBeVisible();
  await expect(page.getByText('Bodyweight').first()).toBeVisible();
});

test('reorder, remove and delete workouts', async ({ app, page }) => {
  await app.open();
  await app.tab('Program');
  await app.button('Move Bench Press up').first().click();
  await app.button('Remove Squat from Workout A').click();
  await app.dialog('Remove Squat?').getByRole('button', { name: 'Remove' }).click();
  await app.button('Add workout').click();
  await expect(page.getByRole('heading', { name: /Workout C/ })).toBeVisible();
  await app.button('Delete Workout C').click();
  await app.dialog('Delete Workout C?').getByRole('button', { name: 'Delete workout' }).click();
  await expect(page.getByRole('heading', { name: /Workout C/ })).toHaveCount(0);
  const saved = await app.savedData((d) => d.program.workouts.length === 2 && d.program.workouts[0]?.liftIds.length === 2);
  const names = saved.program.workouts[0]?.liftIds.map((id) => saved.lifts.find((l) => l.id === id)?.name);
  expect(names).toEqual(['Bench Press', 'Barbell Row']);
});

test('custom plates change how weights are loaded', async ({ app, page }) => {
  await app.open();
  await app.tab('Settings');
  await page.getByRole('button', { name: /^Plates/ }).click();
  for (const p of ['25', '15', '1.25', '2.5', '5']) await app.button(`Remove ${p} kg plates`).click();
  await expect(page.getByText(/^\d+ kg$/)).toHaveCount(2); // 20 and 10 left
  await page.getByLabel('New plate size in kg').fill('0.5');
  await app.button('Add').click();
  await expect(page.getByText('0.5 kg')).toBeVisible();
  const saved = await app.savedData((d) => d.settings.plates.includes(0.5));
  expect(saved.settings.plates).toEqual([20, 10, 0.5]);
});

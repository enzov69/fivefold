import { expect, test, type Page } from '@playwright/test';

/** Opens the app fresh and closes the install guide. */
async function open(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Install Fivefold' })).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();
  return errors;
}

/** Logs every set of every exercise in the open workout as complete. */
async function completeAllSets(page: Page) {
  const sets = page.getByRole('button', { name: /^Set not logged/ });
  while (await sets.count()) await sets.first().click();
}

test('first launch shows the starting program without errors', async ({ page }) => {
  const errors = await open(page);
  await expect(page.getByRole('heading', { name: 'Fivefold 5×5' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start Workout A' })).toBeVisible();
  await expect(page.getByText('Squat').first()).toBeVisible();
  await expect(page.getByText('5×5  20 kg').first()).toBeVisible();
  // Nothing scrolls sideways on a phone.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('install guide stays dismissed after reload', async ({ page }) => {
  await open(page);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Start Workout A' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Install Fivefold' })).toHaveCount(0);
});

test('a full workout raises the weights and moves to workout B', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start Workout A' }).click();
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible();
  await completeAllSets(page);
  await expect(page.getByRole('button', { name: '5 of 5 reps' })).toHaveCount(15);
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await expect(page.getByRole('heading', { name: 'Workout saved' })).toBeVisible();
  await expect(page.getByText('Squat: 20 → 22.5 kg next time.')).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();

  await expect(page.getByRole('button', { name: 'Start Workout B' })).toBeVisible();
  await expect(page.getByText('5×5  22.5 kg').first()).toBeVisible();

  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'History' }).click();
  await expect(page.getByText('1 workout logged')).toBeVisible();
});

test('missed reps repeat the weight', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start Workout A' }).click();
  const squat = page.getByRole('region', { name: 'Squat', exact: true });
  const first = squat.getByRole('button').nth(1); // [0] is the exercise header
  await first.click(); // 5
  await first.click(); // 4
  await expect(squat.getByRole('button', { name: '4 of 5 reps' })).toBeVisible();
  await expect(page.getByText(/Longer rest/)).toBeVisible();
  await completeAllSets(page);
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await expect(page.getByText(/Squat: .*20 kg/)).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('5×5  20 kg').first()).toBeVisible();
});

test('an unfinished workout survives closing the app', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start Workout A' }).click();
  await page.getByRole('button', { name: /^Set not logged/ }).first().click();
  await page.getByRole('button', { name: /^Set not logged/ }).first().click();
  await page.waitForTimeout(400); // saves are batched for 200 ms
  await page.reload();
  // Reopens straight into the workout.
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible();
  await expect(page.getByRole('button', { name: '5 of 5 reps' })).toHaveCount(2);
  await page.getByRole('button', { name: 'Minimise workout' }).click();
  await expect(page.getByText('2 of 15 sets logged')).toBeVisible();
});

test('finishing with unlogged sets asks first', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start Workout A' }).click();
  await page.getByRole('button', { name: 'Finish workout' }).click();
  const dlg = page.getByRole('alertdialog', { name: 'Finish workout?' });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByText(/Squat: nothing logged/)).toBeVisible();
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible();
});

test('warmup sets are listed and can be ticked', async ({ page }) => {
  await open(page);
  // Raise the squat so it needs warmups.
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Program' }).click();
  await page.getByRole('button', { name: /^Squat/ }).first().click();
  const field = page.getByLabel('Squat weight in kg');
  await field.fill('100');
  await field.press('Enter');
  await expect(page.getByText('40 kg per side')).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Today' }).click();
  await page.getByRole('button', { name: 'Start Workout A' }).click();
  await page.getByRole('button', { name: 'Warmup', exact: true }).click();
  const warm = page.getByRole('region', { name: 'Squat warmup' });
  await expect(warm.getByText('5 × 20 kg')).toHaveCount(2);
  const rows = warm.getByRole('button');
  const n = await rows.count();
  expect(n).toBeGreaterThanOrEqual(4);
  for (let i = 0; i < n; i++) await rows.nth(i).click();
  await expect(page.getByText(/Warmup rest/)).toBeVisible();
});

test('switching to pounds converts weights', async ({ page }) => {
  await open(page);
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Pounds' }).click();
  await page.getByRole('button', { name: 'Switch to lb' }).click();
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Today' }).click();
  await expect(page.getByText('5×5  45 lb').first()).toBeVisible();
});

test('export a backup and restore it', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start Workout A' }).click();
  await completeAllSets(page);
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await page.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Settings' }).click();
  const downloads: string[] = [];
  page.on('download', async (d) => { downloads.push(d.suggestedFilename()); await d.saveAs(`test-results/${d.suggestedFilename()}`); });
  await page.getByRole('button', { name: /Export backup/ }).click();
  await expect(page.getByRole('alertdialog', { name: 'Backup saved' })).toBeVisible();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => downloads.length).toBe(2);
  const json = downloads.find((n) => n.endsWith('.json'))!;
  expect(downloads.some((n) => n.endsWith('.csv'))).toBe(true);

  // Reset the program, then restore the backup to bring the progress back.
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Program' }).click();
  await page.getByRole('button', { name: 'Reset program' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reset program' }).click();
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Today' }).click();
  await expect(page.getByRole('button', { name: 'Start Workout A' })).toBeVisible();

  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Settings' }).click();
  await page.locator('input[type=file]').setInputFiles(`test-results/${json}`);
  await expect(page.getByRole('alertdialog', { name: 'Replace your data with this backup?' })).toBeVisible();
  await page.getByRole('button', { name: 'Restore backup' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Today' }).click();
  await expect(page.getByRole('button', { name: 'Start Workout B' })).toBeVisible();

  // The data from before the restore is kept as an automatic backup.
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: /Automatic backups/ }).click();
  await expect(page.getByText(/Before a restore/)).toBeVisible();
});

test('a file that is not a backup is refused', async ({ page }) => {
  await open(page);
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Settings' }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'evil.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"nope"}') });
  await expect(page.getByRole('alertdialog', { name: "Can't restore this file" })).toBeVisible();
});

test('works offline after the first visit', async ({ page, context }) => {
  await open(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload(); // now controlled by the service worker
  await expect(page.getByRole('button', { name: 'Start Workout A' })).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Start Workout A' })).toBeVisible();
  await context.setOffline(false);
});

test('the app makes no requests to other sites', async ({ page }) => {
  const foreign: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost:4173/')) foreign.push(r.url()); });
  await open(page);
  await page.getByRole('button', { name: 'Start Workout A' }).click();
  await completeAllSets(page);
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  for (const tab of ['Program', 'History', 'Progress', 'Settings']) {
    await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: tab }).click();
  }
  expect(foreign.filter((u) => !u.startsWith('data:') && !u.startsWith('blob:'))).toEqual([]);
});

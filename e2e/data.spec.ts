import { readFile } from 'node:fs/promises';
import type { Download } from '@playwright/test';
import { expect, test } from './fixtures';
import { withHistory } from './seed';

test('switching to pounds converts weights', async ({ app, page }) => {
  await app.open();
  await app.tab('Settings');
  await app.button('Pounds').click();
  await app.button('Switch to lb').click();
  await app.tab('Today');
  await expect(page.getByText('5×5  45 lb').first()).toBeVisible();
});

test('export a backup and restore it', async ({ app, page }, testInfo) => {
  await app.open({ seed: withHistory(3) });
  await app.tab('Settings');
  const files: Download[] = [];
  page.on('download', (d) => files.push(d));
  await app.button(/Export backup/).click();
  await expect(app.dialog('Backup saved')).toBeVisible();
  await app.button('OK').click();
  await expect.poll(() => files.length).toBe(2);
  const backup = files.find((d) => d.suggestedFilename().endsWith('.json'));
  expect(files.some((d) => d.suggestedFilename().endsWith('.csv'))).toBe(true);
  if (!backup) throw new Error('no backup file');
  const path = testInfo.outputPath(backup.suggestedFilename());
  await backup.saveAs(path);
  expect(JSON.parse(await readFile(path, 'utf8')).format).toBe('fivefold-backup');

  // Reset the program, then restore the backup to bring the progress back.
  await app.tab('Program');
  await app.button('Reset program').click();
  await app.dialog('Reset program?').getByRole('button', { name: 'Reset program' }).click();
  await app.tab('Settings');
  await page.locator('input[type=file]').setInputFiles(path);
  await expect(app.dialog('Replace your data with this backup?')).toContainText('3 workouts');
  await app.button('Restore backup').click();
  await app.button('OK').click();
  await app.tab('Today');
  await expect(app.button('Start workout B')).toBeVisible();

  // The data from before the restore is kept as an automatic backup.
  await app.tab('Settings');
  await app.button(/Automatic backups/).click();
  await expect(page.getByText(/Before a restore/)).toBeVisible();
});

test('a file that is not a backup is refused', async ({ app, page }) => {
  await app.open();
  await app.tab('Settings');
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'evil.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"nope"}') });
  await expect(app.dialog("Can't restore this file")).toBeVisible();
});

test('works offline after the first visit', async ({ app, page, context }) => {
  await app.open();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload(); // now controlled by the service worker
  await expect(app.button('Start workout A')).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(app.button('Start workout A')).toBeVisible();
  await context.setOffline(false);
});

test('the app makes no requests to other sites', async ({ app, page, baseURL }) => {
  const foreign: string[] = [];
  const own = new URL(baseURL ?? 'http://localhost:4173/').origin;
  page.on('request', (r) => {
    const url = r.url();
    if (!url.startsWith(`${own}/`) && !url.startsWith('data:') && !url.startsWith('blob:')) foreign.push(url);
  });
  await app.open({ seed: withHistory(3) });
  await app.startWorkout('B');
  await app.completeAllSets();
  await app.finishWorkout();
  for (const tab of ['Program', 'History', 'Progress', 'Settings'] as const) await app.tab(tab);
  expect(foreign).toEqual([]);
});

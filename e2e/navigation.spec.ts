import { expect, test } from './fixtures';
import { withHistory } from './seed';

const scrollTop = (page: import('@playwright/test').Page) =>
  page.locator('main.tab-body').evaluate((el) => Math.round(el.scrollTop));

test('each tab keeps its scroll position; tapping the current tab goes back to the top', async ({ app, page }) => {
  await app.open({ seed: withHistory(6) });
  await app.tab('Progress');
  await page.locator('main.tab-body').evaluate((el) => {
    el.scrollTop = 400;
  });
  await app.tab('Today');
  expect(await scrollTop(page)).toBe(0);
  await app.tab('Progress');
  expect(await scrollTop(page)).toBe(400);
  await app.tab('Progress');
  await expect.poll(() => scrollTop(page)).toBe(0);
});

test('Escape closes dialogs and sheets', async ({ app, page }) => {
  await app.open();
  await app.startWorkout();
  await app.button('Note').click();
  await expect(page.getByRole('dialog', { name: 'Note' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Note' })).toHaveCount(0);
  await app.button('Discard workout').click();
  await expect(app.dialog('Discard this workout?')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(app.dialog('Discard this workout?')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible();
});

test('finishing a workout from another tab lands on Today', async ({ app, page }) => {
  await app.open();
  await app.startWorkout();
  await app.button('Minimise workout').click();
  await app.tab('History');
  await app.button('Continue workout').click();
  await app.completeAllSets();
  await app.finishWorkout();
  await expect(app.button('Start workout B')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Today' })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('"Remind me later" hides the install guide only until the next visit', async ({ app, page }) => {
  await app.open({ showInstallGuide: true });
  await app.button('Remind me later').click();
  await expect(page.getByRole('heading', { name: 'Install Fivefold' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Install Fivefold' })).toBeVisible();
});

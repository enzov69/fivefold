import { expect, test } from './fixtures';
import { withHistory } from './seed';

test('first launch shows the install guide, then setup, then the starting program', async ({ app, page }) => {
  await app.open({ showInstallGuide: true, firstRun: true });
  await expect(page.getByRole('heading', { name: 'Install Fivefold' })).toBeVisible();
  await app.button('Got it').click();
  await expect(page.getByRole('heading', { name: 'Welcome to Fivefold' })).toBeVisible();
  await app.button('Skip').click();
  await expect(page.getByRole('heading', { name: 'Fivefold 5×5' })).toBeVisible();
  await expect(app.button('Start workout A')).toBeVisible();
  await expect(page.getByText('5×5 20 kg').first()).toBeVisible();
  // Nothing scrolls sideways on a phone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await page.reload();
  await expect(app.button('Start workout A')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Install Fivefold' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Welcome to Fivefold' })).toHaveCount(0);
});

test('a long break offers lighter weights', async ({ app, page }) => {
  await app.open({ seed: withHistory(4, 30) });
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Welcome to Fivefold' })).toHaveCount(0);
  await app.button('Lower weights').click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toHaveCount(0);
  await app.savedData((d) => d.breakPromptHandledFor !== null);
});

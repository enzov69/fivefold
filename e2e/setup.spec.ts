import { expect, test } from './fixtures';
import { withHistory } from './seed';

const squatLine = (page: import('@playwright/test').Page) => page.locator('.lift-line', { hasText: 'Squat' }).first();

test.describe('first-run setup', () => {
  test("an experienced lifter's starting weights come from a recent set", async ({ app, page }) => {
    await app.open({ firstRun: true });
    await expect(page.getByRole('heading', { name: 'Welcome to Fivefold' })).toBeVisible();
    await app.button('Continue').click();
    await app.button(/I've lifted before/).click();
    await expect(page.getByRole('heading', { name: 'Your lifts' })).toBeVisible();
    await page.getByLabel('Squat weight lifted (kg)').fill('100');
    await expect(page.locator('.setup-lift', { hasText: 'Squat' })).toContainText('Start 62.5 kg');
    await page.getByLabel('Deadlift weight lifted (kg)').fill('140');
    await page.getByLabel(/Deadlift reps/).fill('3');
    // Typing a starting weight instead.
    await app.button('Type weights').click();
    await page.getByLabel('Bench Press starting weight (kg)').fill('51');
    await expect(page.locator('.setup-lift', { hasText: 'Bench Press' })).toContainText('Start 50 kg');
    await app.button('From a recent set').click();
    await app.button('Continue').click();

    await expect(page.getByRole('heading', { name: 'Starting weights' })).toBeVisible();
    await expect(page.locator('.row', { hasText: 'Squat' })).toContainText('62.5');
    // 140 × 3 → e1RM 154 → 55% ≈ 84.7 → 82.5 kg.
    await expect(page.locator('.row', { hasText: 'Deadlift' })).toContainText('82.5');
    await app.button('Continue').click();

    await expect(page.getByRole('heading', { name: 'Training days' })).toBeVisible();
    await app.button('Friday').click();
    await app.button('Saturday').click();
    await app.button('Start training').click();

    await expect(app.button('Start workout A')).toBeVisible();
    await expect(squatLine(page)).toContainText('62.5 kg');
    const saved = await app.savedData((d) => d.setupDone === true);
    expect(saved.program.trainingDays).toEqual([1, 3, 6]);
    expect(saved.lifts.find((l) => l.name === 'Deadlift')?.weight).toBe(82.5);

    await page.reload();
    await expect(app.button('Start workout A')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Welcome to Fivefold' })).toHaveCount(0);
  });

  test('a new lifter in pounds starts light with their bar', async ({ app, page }) => {
    await app.open({ firstRun: true });
    await app.button('Pounds (lb)').click();
    await page.getByRole('radio', { name: /35 lb/ }).click();
    await app.button('Continue').click();
    await app.button(/New to barbell training/).click();
    await expect(page.locator('.row', { hasText: 'Squat' })).toContainText('35');
    await expect(page.locator('.row', { hasText: 'Deadlift' })).toContainText('95');
    await app.button('Continue').click();
    await app.button('Start training').click();
    await expect(squatLine(page)).toContainText('35 lb');
    const saved = await app.savedData((d) => d.setupDone === true);
    expect(saved.settings.unit).toBe('lb');
    expect(saved.lifts.every((l) => l.barWeight === 35)).toBe(true);
  });

  test('skipping keeps what was chosen so far', async ({ app, page }) => {
    await app.open({ firstRun: true });
    await app.button('Pounds (lb)').click();
    await app.button('Continue').click();
    await app.button('Skip').click();
    await expect(squatLine(page)).toContainText('45 lb');
    await app.savedData((d) => d.setupDone === true && d.settings.unit === 'lb');
  });

  test('can be opened again from Today before the first workout', async ({ app, page }) => {
    await app.open();
    await app.button('work out your start').click();
    await expect(page.getByRole('heading', { name: 'Welcome to Fivefold' })).toBeVisible();
    await app.button('Skip').click();
    await expect(app.button('Start workout A')).toBeVisible();
  });
});

test.describe('planning the next workout', () => {
  test('adjust weights for the next workout', async ({ app, page }) => {
    await app.open();
    await app.button('Adjust weights').click();
    const sheet = page.getByRole('dialog', { name: 'Adjust weights' });
    await sheet.getByRole('button', { name: 'Increase Squat' }).click();
    await sheet.getByRole('button', { name: 'Increase Squat' }).click();
    await expect(sheet.getByLabel('Squat weight (kg)')).toHaveValue('25');
    await sheet.getByLabel('Barbell Row weight (kg)').fill('41');
    await sheet.getByRole('button', { name: 'Save weights' }).click();
    await expect(sheet).toHaveCount(0);
    await expect(squatLine(page)).toContainText('25 kg');
    const saved = await app.savedData((d) => d.lifts.some((l) => l.name === 'Barbell Row' && l.weight === 41));
    expect(saved.lifts.find((l) => l.name === 'Squat')?.weight).toBe(25);
  });

  test('move the next workout to another day, then back', async ({ app, page }) => {
    await app.open();
    await app.button('Reschedule').click();
    const sheet = page.getByRole('dialog', { name: 'Move to another day' });
    await sheet.getByRole('button', { name: /^Tomorrow, / }).click();
    await expect(page.locator('.moved-tag')).toBeVisible();
    await app.savedData((d) => d.program.nextDate !== undefined);
    await app.button('Reschedule').click();
    await sheet.getByRole('button', { name: 'Back to my training days' }).click();
    await expect(page.locator('.moved-tag')).toHaveCount(0);
    await app.savedData((d) => d.program.nextDate === undefined);
  });
});

test('welcome back after a week off previews the lighter weights', async ({ app, page }) => {
  const seed = withHistory(4, 9);
  const squat = seed.lifts.find((l) => l.name === 'Squat');
  if (squat) squat.weight = 100;
  await app.open({ seed });
  const card = page.locator('.card', { has: page.getByRole('heading', { name: 'Welcome back' }) });
  await expect(card).toContainText('9 days');
  await expect(card).toContainText('Lower all weights by 5%');
  await expect(card.getByRole('listitem').filter({ hasText: 'Squat' })).toContainText('95');
  await card.getByRole('button', { name: 'Increase deload percent' }).click();
  await expect(card.getByRole('listitem').filter({ hasText: 'Squat' })).toContainText('90');
  await app.button('Lower weights').click();
  const saved = await app.savedData((d) => d.breakPromptHandledFor !== null);
  expect(saved.lifts.find((l) => l.name === 'Squat')?.weight).toBe(90);
});

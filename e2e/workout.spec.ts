import { expect, test } from './fixtures';

test('a full workout raises the weights and moves to workout B', async ({ app, page }) => {
  await app.open();
  await app.startWorkout();
  await app.completeAllSets();
  await expect(page.getByRole('button', { name: /: 5 of 5 reps$/ })).toHaveCount(15);
  await app.button('Finish workout').click();
  const squat = page.getByRole('listitem', { name: 'Squat' });
  await expect(squat).toContainText('20 → 22.5 kg');
  await expect(squat).toContainText('Up');
  await app.button('Done').click();
  await expect(app.button('Start workout B')).toBeVisible();
  await expect(page.getByText('5×5 22.5 kg').first()).toBeVisible();
  await app.tab('History');
  await expect(page.getByText('1 workout logged')).toBeVisible();
});

test('missed reps repeat the weight, with a longer rest', async ({ app, page }) => {
  await app.open();
  await app.startWorkout();
  const first = app.button('Squat set 1 of 5: not logged');
  await first.click();
  await app.button('Squat set 1 of 5: 5 of 5 reps').click();
  await expect(app.button('Squat set 1 of 5: 4 of 5 reps')).toBeVisible();
  await expect(page.getByRole('timer')).toContainText(/Missed set.*Longer rest 5:00/);
  await app.completeAllSets();
  await app.button('Finish workout').click();
  await expect(page.getByRole('listitem', { name: 'Squat' })).toContainText(/20 kg again next time/);
});

test('press and hold a set to pick the reps', async ({ app, page }) => {
  await app.open();
  await app.startWorkout();
  await app.longPress(app.button('Squat set 3 of 5: not logged'));
  await page.getByRole('dialog', { name: 'Squat, set 3' }).getByRole('button', { name: '2 reps' }).click();
  await expect(app.button('Squat set 3 of 5: 2 of 5 reps')).toBeVisible();
});

test('the rest timer can be extended, stopped, and followed from other screens', async ({ app, page }) => {
  await app.open();
  await app.startWorkout();
  await app.button('Squat set 1 of 5: not logged').click();
  const timer = page.getByRole('timer');
  await expect(timer).toContainText('Total 3:00');
  await app.button('Add 30 seconds of rest').click();
  await expect(timer).toContainText('Total 3:30');

  await app.button('Minimise workout').click();
  await expect(app.button(/Rest \d:\d\d left/)).toBeVisible();
  await app.tab('Progress');
  await app.button(/Back to workout/).click();
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible();

  await app.button('Stop rest timer').click();
  await expect(timer).toHaveCount(0);
});

test('an unfinished workout survives closing the app', async ({ app, page }) => {
  await app.open();
  await app.startWorkout();
  await app.button('Squat set 1 of 5: not logged').click();
  await app.button('Squat set 2 of 5: not logged').click();
  await app.savedData((d) => d.active?.lifts[0]?.sets.filter((r) => r !== null).length === 2);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible();
  await expect(page.getByRole('button', { name: /: 5 of 5 reps$/ })).toHaveCount(2);
  await app.button('Minimise workout').click();
  await expect(page.getByText('2 of 15 sets logged')).toBeVisible();
});

test('finishing early explains what will happen', async ({ app, page }) => {
  await app.open();
  await app.startWorkout();
  await app.button('Squat set 1 of 5: not logged').click();
  await app.button('Finish workout').click();
  const dialog = app.dialog('Finish workout?');
  await expect(dialog.getByText(/Squat: 4 sets not logged, so it counts as a miss/)).toBeVisible();
  await expect(dialog.getByText(/Bench Press: nothing logged/)).toBeVisible();
  await app.button('Go back').click();
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible();
});

test('the screen behind the workout cannot be reached', async ({ app, page }) => {
  await app.open();
  await app.startWorkout();
  // Everything under the workout is inert: no taps, no focus, hidden from screen readers.
  const tabs = page.getByRole('navigation', { name: 'Sections' });
  expect(await tabs.evaluate((el) => el.closest('[inert]') !== null)).toBe(true);
  await app.button('Minimise workout').click();
  expect(await tabs.evaluate((el) => el.closest('[inert]') !== null)).toBe(false);
});

test('warmups are loadable and the last one starts a short rest', async ({ app, page }) => {
  await app.open();
  await app.tab('Program');
  await page
    .getByRole('button', { name: /^Squat/ })
    .first()
    .click();
  const field = page.getByLabel('Squat weight');
  await field.fill('100');
  await field.press('Enter');
  await expect(page.getByText('25 + 15 kg per side')).toBeVisible();
  await app.button('Back').click();
  await app.tab('Today');
  await app.startWorkout();
  await expect(page.getByText('25 + 15 kg per side')).toBeVisible();
  await app.button('Warmup').click();
  const warmup = page.getByRole('region', { name: 'Squat warmup' });
  await expect(warmup.getByText('5 × 20 kg')).toHaveCount(2);
  const rows = warmup.getByRole('button');
  const count = await rows.count();
  expect(count).toBeGreaterThanOrEqual(4);
  for (let i = 0; i < count; i++) await rows.nth(i).click();
  await expect(page.getByText(/Warmup rest/)).toBeVisible();
});

test('changing a weight mid-workout says it applies today', async ({ app, page }) => {
  await app.open();
  await app.startWorkout();
  await app.button('Squat set 1 of 5: not logged').click();
  await page.getByRole('button', { name: /^Squat 5×5/ }).click();
  await expect(page.getByText("Today's weight")).toBeVisible();
  await expect(page.getByText(/The 1 set you've logged will be saved at the new weight/)).toBeVisible();
});

test('a tap turns on rest timer sound (iOS only allows it from a completed tap)', async ({ app, page }) => {
  // A stand-in for Web Audio that records which event each resume() came from. iOS ignores
  // resume() when a touch starts (pointerdown); it has to come from the click that ends the tap.
  await page.addInitScript(() => {
    const events: string[] = [];
    (window as unknown as { resumedOn: string[] }).resumedOn = events;
    class FakeAudioContext {
      state = 'suspended';
      resume() {
        events.push(window.event?.type ?? '');
        return Promise.resolve();
      }
    }
    Object.defineProperty(window, 'AudioContext', { value: FakeAudioContext });
  });
  await app.open();
  await app.startWorkout();
  await app.button('Squat set 1 of 5: not logged').tap();
  await expect(app.button('Squat set 1 of 5: 5 of 5 reps')).toBeVisible();
  const events = await page.evaluate(() => (window as unknown as { resumedOn: string[] }).resumedOn);
  expect(events).toContain('click');
});

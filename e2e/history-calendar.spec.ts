import { expect, test } from './fixtures';
import { withHistory } from './seed';

const DAY = 86_400_000;

test('calendar marks training days and opens a workout from its day', async ({ app, page }) => {
  // Three workouts, the last one today; the middle one missed a rep.
  const seed = withHistory(3, 0);
  const missed = seed.history[1]?.lifts[0];
  if (missed) missed.sets = [5, 5, 5, 5, 4];
  await app.open({ seed });
  await app.tab('History');
  await app.button('Calendar').click();
  const month = new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  await expect(page.getByRole('group', { name: `${month} calendar` })).toBeVisible();
  await expect(page.getByRole('button', { name: /missed reps$/ })).toHaveCount(
    new Date(Date.now() - 2 * DAY).getMonth() === new Date().getMonth() ? 1 : 0,
  );
  await expect(app.button('Next month')).toBeDisabled();

  const today = page.locator('button[aria-current="date"]');
  await expect(today).toHaveAccessibleName(/Workout [AB], all reps completed$/);
  await today.click();
  await expect(page.getByLabel('Note')).toHaveValue('Felt strong');
  await page.getByRole('button', { name: 'Back' }).click();

  // The calendar is still showing after coming back; earlier months are a tap away.
  await app.button('Previous month').click();
  const previous = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);
  await expect(
    page.getByRole('group', { name: `${previous.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })} calendar` }),
  ).toBeVisible();
  await expect(app.button('Next month')).toBeEnabled();
});

test('a day with two workouts lists both', async ({ app, page }) => {
  const seed = withHistory(2, 0);
  const last = seed.history.at(-1);
  if (last) seed.history.push({ ...structuredClone(last), id: 'again', startedAt: last.startedAt - 60_000, note: '' });
  await app.open({ seed });
  await app.tab('History');
  await app.button('Calendar').click();
  await page.locator('button[aria-current="date"]').click();
  await expect(app.button('Show the whole month')).toBeVisible();
  await expect(page.locator('.list .row.link')).toHaveCount(2);
  await app.button('Show the whole month').click();
  await expect(app.button('Show the whole month')).toHaveCount(0);
});

test('notes filter shows only workouts with a note', async ({ app, page }) => {
  await app.open({ seed: withHistory(4) });
  await app.tab('History');
  await app.button('Notes').click();
  await expect(page.getByText('1 note', { exact: true })).toBeVisible();
  await expect(page.locator('.note-text')).toHaveText(['Felt strong']);
  await page.getByRole('button', { name: /Felt strong/ }).click();
  await expect(page.getByLabel('Note')).toHaveValue('Felt strong');
});

test('progress charts switch between weight, 1RM, volume and reps', async ({ app, page }) => {
  await app.open({ seed: withHistory(4) });
  await app.tab('Progress');
  const metrics = page.getByRole('group', { name: 'Chart shows' });
  await metrics.getByRole('button', { name: 'Volume' }).click();
  await expect(metrics.getByRole('button', { name: 'Volume' })).toHaveAttribute('aria-pressed', 'true');
  // Squat at 20, 22.5, 25, 27.5 kg × 25 reps.
  await expect(page.getByRole('img', { name: /^Squat volume per workout: 4 entries, from 500 to 687.5 kg/ })).toBeVisible();
  await metrics.getByRole('button', { name: 'Total reps' }).click();
  await expect(page.getByRole('img', { name: /^Squat reps per workout: .* from 25 to 25 reps/ })).toBeVisible();

  await app.button('Squat').click();
  const route = page.locator('.layer-route');
  await route.getByRole('group').first().getByRole('button', { name: 'Progress' }).click();
  const liftMetrics = route.getByRole('group', { name: 'Chart shows' });
  await expect(route.getByText('All reps completed')).toBeVisible();
  await liftMetrics.getByRole('button', { name: 'Est. 1RM' }).click();
  await expect(route.getByRole('heading', { name: 'Estimated 1-rep max' })).toBeVisible();
  await expect(route.getByText('Best estimated 1RM')).toBeVisible();
  await liftMetrics.getByRole('button', { name: 'Volume' }).click();
  await expect(route.getByText('Total volume')).toBeVisible();
  await expect(route.locator('.stat', { hasText: 'Total volume' })).toContainText('2,375');
});

test('body weight shows a 7-day average line and stat', async ({ app, page }) => {
  const seed = withHistory(2);
  const now = Date.now();
  seed.bodyWeights = [
    { id: 'a', date: now - 20 * DAY, weight: 82 },
    { id: 'b', date: now - 6 * DAY, weight: 81 },
    { id: 'c', date: now - 3 * DAY, weight: 80 },
    { id: 'd', date: now - DAY, weight: 79 },
  ];
  await app.open({ seed });
  await app.tab('Progress');
  await expect(page.getByRole('img', { name: /^Body weight: 4 entries, from 82 to 79 kg; 7-day average 80 kg/ })).toBeVisible();
  await expect(page.locator('.bw-stats')).toContainText('7-day average80kg');
  await app.button('All entries ›').click();
  await expect(page.locator('.stat', { hasText: '7-day average' })).toContainText('80');
});

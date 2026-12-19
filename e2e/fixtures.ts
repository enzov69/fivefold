/**
 * Shared setup for the browser tests: an `app` helper that opens Fivefold (optionally with
 * seeded data), navigates, and fails the test on any console error.
 */

import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { defaultData } from '../src/domain/defaults';
import type { AppData } from '../src/domain/types';

const DATA_KEY = 'fivefold-data';
const INSTALL_GUIDE_KEY = 'fivefold-install-guide-seen';

type Tab = 'Today' | 'Program' | 'History' | 'Progress' | 'Settings';

export interface OpenOptions {
  /** Data to start with (written as the stored copy before the app loads). */
  seed?: AppData;
  /** Leave the install guide showing, as on a first visit in Safari. */
  showInstallGuide?: boolean;
  /**
   * Start as a brand-new install, with first-run setup showing. Otherwise a test without a
   * seed starts from the default program with setup already out of the way.
   */
  firstRun?: boolean;
}

export class App {
  readonly errors: string[] = [];

  constructor(readonly page: Page) {
    page.on('console', (m) => {
      if (m.type() === 'error') this.errors.push(m.text());
    });
    page.on('pageerror', (e) => this.errors.push(e.message));
  }

  async open({ seed, showInstallGuide = false, firstRun = false }: OpenOptions = {}): Promise<void> {
    const data = seed ?? (firstRun ? null : defaultData('kg'));
    await this.page.addInitScript(
      ([dataKey, guideKey, data, hideGuide]) => {
        // Only on the first load, so reloads see what the app saved.
        if (sessionStorage.getItem('seeded')) return;
        sessionStorage.setItem('seeded', '1');
        if (hideGuide) localStorage.setItem(guideKey, '1');
        if (data) localStorage.setItem(dataKey, data);
      },
      [DATA_KEY, INSTALL_GUIDE_KEY, data ? JSON.stringify(data) : null, !showInstallGuide] as const,
    );
    await this.page.goto('./');
  }

  tab(name: Tab): Promise<void> {
    return this.page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name }).click();
  }

  /** A button by its accessible name (a string matches the whole name exactly). */
  button(name: string | RegExp): Locator {
    return this.page.getByRole('button', { name, exact: typeof name === 'string' });
  }

  dialog(name: string | RegExp): Locator {
    return this.page.getByRole('alertdialog', { name });
  }

  async startWorkout(name = 'A'): Promise<void> {
    await this.button(`Start workout ${name}`).click();
    await expect(this.page.getByRole('heading', { name: `Workout ${name}` })).toBeVisible();
  }

  /** Logs every set of the open workout at the target reps. */
  async completeAllSets(): Promise<void> {
    const unlogged = this.page.getByRole('button', { name: /: not logged$/ });
    while ((await unlogged.count()) > 0) await unlogged.first().click();
  }

  async finishWorkout(): Promise<void> {
    await this.button('Finish workout').click();
    await expect(this.page.getByRole('heading', { name: 'Workout saved' })).toBeVisible();
    await this.button('Done').click();
  }

  /** The stored copy of the app's data, once it matches `check` (saves are batched). */
  async savedData(check: (d: AppData) => boolean = () => true): Promise<AppData> {
    let latest: AppData | null = null;
    await expect
      .poll(async () => {
        const raw = await this.page.evaluate((key) => localStorage.getItem(key), DATA_KEY);
        latest = raw ? (JSON.parse(raw) as AppData) : null;
        return latest !== null && check(latest);
      })
      .toBe(true);
    if (!latest) throw new Error('no saved data');
    return latest;
  }

  /** Presses and holds, as on a phone. */
  async longPress(target: Locator): Promise<void> {
    const box = await target.boundingBox();
    if (!box) throw new Error('target not visible');
    await this.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await this.page.mouse.down();
    await expect(this.page.getByRole('dialog')).toBeVisible();
    await this.page.mouse.up();
  }
}

export const test = base.extend<{ app: App }>({
  app: async ({ page }, use) => {
    const app = new App(page);
    await use(app);
    expect(app.errors, 'console errors').toEqual([]);
  },
});

export { expect };

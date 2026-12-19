import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

type Listener = (event: { waitUntil: (p: Promise<unknown>) => void }) => void;

/** Runs the service worker source with stand-ins for its globals and fires `activate`. */
async function activate(existing: string[], version: string): Promise<string[]> {
  const source = readFileSync('src/sw/service-worker.js', 'utf8');
  const listeners = new Map<string, Listener>();
  const deleted: string[] = [];
  const self = {
    addEventListener: (type: string, fn: Listener) => listeners.set(type, fn),
    clients: { claim: async () => undefined },
  };
  const caches = {
    keys: async () => existing,
    delete: async (key: string) => {
      deleted.push(key);
      return true;
    },
  };
  new Function('VERSION', 'ASSETS', 'self', 'caches', source)(version, [], self, caches);
  const pending: Promise<unknown>[] = [];
  listeners.get('activate')?.({ waitUntil: (p) => pending.push(p) });
  await Promise.all(pending);
  return deleted;
}

it("deletes only this app's old caches when a new version activates", async () => {
  const deleted = await activate(
    ['fivefold-0123456789ab', 'fivefold-ba9876543210', 'another-app-v1', 'workbox-precache'],
    'fivefold-ba9876543210',
  );
  expect(deleted).toEqual(['fivefold-0123456789ab']);
});

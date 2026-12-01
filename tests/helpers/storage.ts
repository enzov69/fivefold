/** In-memory stand-ins for browser storage, with switches to simulate failures. */

import { IDBFactory } from 'fake-indexeddb';
import { type KeyValueStore, Repository, STORAGE_KEYS } from '../../src/data/repository';
import { Store } from '../../src/state/store';
import { NOW } from './builders';

export class MemoryStorage implements KeyValueStore {
  readonly items = new Map<string, string>();
  /** Writes longer than this throw, like a full localStorage. */
  quota = Number.POSITIVE_INFINITY;
  /** Every call throws, like localStorage in some private-browsing modes. */
  broken = false;

  getItem(key: string): string | null {
    if (this.broken) throw new Error('SecurityError');
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.broken) throw new Error('SecurityError');
    if (value.length > this.quota) throw new Error('QuotaExceededError');
    this.items.set(key, value);
  }
}

/** An IndexedDB factory whose open() always fails, as in some private-browsing modes. */
export function unavailableIDB(): IDBFactory {
  const factory = new IDBFactory();
  factory.open = () => {
    throw new Error('IndexedDB is unavailable');
  };
  return factory;
}

export function openRaw(idb: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = idb.open(STORAGE_KEYS.database, 1);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Overwrites the main stored copy with `value`, bypassing validation. */
export async function writePrimary(idb: IDBFactory, value: unknown): Promise<void> {
  const db = await openRaw(idb);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORAGE_KEYS.mainStore, 'readwrite');
    tx.objectStore(STORAGE_KEYS.mainStore).put(value, STORAGE_KEYS.dataKey);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function readMainKeys(idb: IDBFactory): Promise<IDBValidKey[]> {
  const db = await openRaw(idb);
  const keys = await new Promise<IDBValidKey[]>((resolve) => {
    const req = db.transaction(STORAGE_KEYS.mainStore, 'readonly').objectStore(STORAGE_KEYS.mainStore).getAllKeys();
    req.onsuccess = () => resolve(req.result);
  });
  db.close();
  return keys;
}

export interface TestEnv {
  idb: IDBFactory;
  local: MemoryStorage;
  repository: Repository;
  clock: { now: number };
}

export function testEnv(): TestEnv {
  const idb = new IDBFactory();
  const local = new MemoryStorage();
  return { idb, local, repository: new Repository(idb, local), clock: { now: NOW } };
}

/** Opens a store on fresh (or given) storage with a controllable clock. */
export async function openStore(env: TestEnv = testEnv()): Promise<{ store: Store; env: TestEnv }> {
  const store = await Store.open(env.repository, () => env.clock.now);
  return { store, env };
}

/** Logs every set of the active workout at the target reps. */
export function logAll(store: Store): void {
  const lifts = store.data.active?.lifts ?? [];
  for (let e = 0; e < lifts.length; e++) {
    for (let s = 0; s < (lifts[e]?.sets.length ?? 0); s++) store.tapSet(e, s);
  }
}

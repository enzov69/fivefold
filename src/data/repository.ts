/**
 * On-device storage for the app's data.
 *
 * - Primary copy: IndexedDB (each save is one atomic transaction).
 * - Second copy: localStorage, a different storage engine, written on every save.
 * - Backups: IndexedDB; one per day (the newest 14 kept) plus a copy before each restore (5 kept).
 *
 * Every save is stamped, so loading can pick the newer copy if the app was closed between
 * the two writes. Loading never overwrites anything it can't read: a damaged copy is kept
 * aside, the next-best copy is used, and the caller is told so it can save a repaired copy.
 */

import { LIMITS } from '../domain/limits';
import type { AppData } from '../domain/types';
import { validateData } from '../domain/validate';
import { dayKey } from '../lib/dates';
import { completion, openDatabase, request } from './idb';

export const STORAGE_KEYS = {
  database: 'fivefold',
  mainStore: 'main',
  backupStore: 'backups',
  dataKey: 'data',
  mirror: 'fivefold-data',
  mirrorDamaged: 'fivefold-data-unreadable',
  primaryDamaged: 'unreadable',
} as const;

const DB_VERSION = 1;
export const MAX_DAILY_BACKUPS = 14;
export const MAX_RESTORE_POINTS = 5;

type BackupKind = 'daily' | 'before-restore';

interface BackupRecord {
  key: string;
  kind: BackupKind;
  savedAt: number;
  workouts?: number;
  data: unknown;
}

export interface BackupInfo {
  key: string;
  kind: BackupKind;
  savedAt: number;
  workouts: number;
}

export interface LoadResult {
  data: AppData | null;
  /** A message for the person when something had to be recovered. */
  problem: string | null;
}

/** Key-value storage with the subset of the Web Storage API used here (tests pass a fake). */
export type KeyValueStore = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

export class Repository {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private lastStamp = 0;

  constructor(
    private readonly idb: IDBFactory | undefined = globalThis.indexedDB,
    private readonly local: KeyValueStore | undefined = browserLocalStorage(),
  ) {}

  private db(): Promise<IDBDatabase | null> {
    this.dbPromise ??= openDatabase(this.idb, STORAGE_KEYS.database, DB_VERSION, (db) => {
      if (!db.objectStoreNames.contains(STORAGE_KEYS.mainStore)) db.createObjectStore(STORAGE_KEYS.mainStore);
      if (!db.objectStoreNames.contains(STORAGE_KEYS.backupStore)) {
        db.createObjectStore(STORAGE_KEYS.backupStore, { keyPath: 'key' });
      }
    });
    return this.dbPromise;
  }

  /** True when the main database is available (it isn't in some private-browsing modes). */
  async available(): Promise<boolean> {
    return (await this.db()) !== null;
  }

  // ---------------------------------------------------------------- save

  /** Saves both copies. Throws only if neither could be written. */
  async save(input: AppData): Promise<void> {
    this.lastStamp = Math.min(LIMITS.time, Math.max(Date.now(), this.lastStamp + 1, input.savedAt + 1));
    // Canonicalise: whatever is saved is exactly what loading will read back.
    const data = validateData({ ...input, savedAt: this.lastStamp });
    let mirrorOk = false;
    try {
      this.local?.setItem(STORAGE_KEYS.mirror, JSON.stringify(data));
      mirrorOk = this.local !== undefined;
    } catch {
      // Full or unavailable; the database copy still counts.
    }
    const db = await this.db();
    if (!db) {
      if (!mirrorOk) throw new Error('This browser is not letting Fivefold store data.');
      return;
    }
    const tx = db.transaction(STORAGE_KEYS.mainStore, 'readwrite');
    tx.objectStore(STORAGE_KEYS.mainStore).put(data, STORAGE_KEYS.dataKey);
    await completion(tx);
  }

  // ---------------------------------------------------------------- load

  async load(): Promise<LoadResult> {
    const db = await this.db();
    let primary: AppData | null = null;
    let primaryDamaged = false;
    if (db) {
      try {
        const raw: unknown = await request(
          db.transaction(STORAGE_KEYS.mainStore, 'readonly').objectStore(STORAGE_KEYS.mainStore).get(STORAGE_KEYS.dataKey),
        );
        if (raw !== undefined && raw !== null) {
          try {
            primary = validateData(raw);
          } catch {
            primaryDamaged = true;
            await this.keepAside(raw);
          }
        }
      } catch {
        primaryDamaged = true;
      }
    }

    const mirror = this.readMirror();
    if (primary) {
      // If the app was closed between writing the two copies, the second copy can be newer.
      const newest = mirror.data && mirror.data.savedAt > primary.savedAt ? mirror.data : primary;
      return this.loaded(newest, null);
    }
    if (mirror.data) {
      return this.loaded(
        mirror.data,
        primaryDamaged
          ? 'Your main data copy could not be read, so Fivefold used its second copy. Nothing should be missing.'
          : null,
      );
    }
    if (primaryDamaged || mirror.damaged) {
      for (const b of await this.listBackups()) {
        const data = await this.readBackup(b.key);
        if (data) {
          return this.loaded(
            data,
            `Your data could not be read, so Fivefold restored the automatic backup from ${new Date(b.savedAt).toLocaleDateString()}. The damaged copy was kept.`,
          );
        }
      }
      return {
        data: null,
        problem:
          'Your data could not be read and there was no automatic backup. If you exported a backup, restore it from Settings.',
      };
    }
    return { data: null, problem: null };
  }

  private loaded(data: AppData, problem: string | null): LoadResult {
    this.lastStamp = Math.max(this.lastStamp, data.savedAt);
    return { data, problem };
  }

  private readMirror(): { data: AppData | null; damaged: boolean } {
    let raw: string | null = null;
    try {
      raw = this.local?.getItem(STORAGE_KEYS.mirror) ?? null;
    } catch {
      return { data: null, damaged: false };
    }
    if (!raw) return { data: null, damaged: false };
    try {
      return { data: validateData(JSON.parse(raw)), damaged: false };
    } catch {
      try {
        this.local?.setItem(STORAGE_KEYS.mirrorDamaged, raw);
      } catch {
        // Best effort.
      }
      return { data: null, damaged: true };
    }
  }

  private async keepAside(value: unknown): Promise<void> {
    const db = await this.db();
    if (!db) return;
    try {
      const tx = db.transaction(STORAGE_KEYS.mainStore, 'readwrite');
      tx.objectStore(STORAGE_KEYS.mainStore).put(value, STORAGE_KEYS.primaryDamaged);
      await completion(tx);
    } catch {
      // Best effort.
    }
  }

  // ---------------------------------------------------------------- backups

  /** Keeps `data` as today's backup unless there already is one. Pass the last saved state, not the new one. */
  async makeDailyBackup(data: AppData, now = Date.now()): Promise<void> {
    const db = await this.db();
    if (!db) return;
    const key = `daily-${dayKey(now)}`;
    const store = STORAGE_KEYS.backupStore;
    const existing = await request(db.transaction(store, 'readonly').objectStore(store).getKey(key));
    if (existing !== undefined) return;
    await this.putBackup(db, { key, kind: 'daily', savedAt: now, workouts: data.history.length, data });
    await this.prune(db, 'daily', MAX_DAILY_BACKUPS);
  }

  /** Keeps a copy before a restore. Returns false where backups aren't possible (no IndexedDB). */
  async saveRestorePoint(data: AppData, now = Date.now()): Promise<boolean> {
    const db = await this.db();
    if (!db) return false;
    await this.putBackup(db, {
      key: `before-restore-${now}`,
      kind: 'before-restore',
      savedAt: now,
      workouts: data.history.length,
      data,
    });
    await this.prune(db, 'before-restore', MAX_RESTORE_POINTS);
    return true;
  }

  private async putBackup(db: IDBDatabase, record: BackupRecord): Promise<void> {
    const tx = db.transaction(STORAGE_KEYS.backupStore, 'readwrite');
    tx.objectStore(STORAGE_KEYS.backupStore).put(record);
    await completion(tx);
  }

  private async prune(db: IDBDatabase, kind: BackupKind, keep: number): Promise<void> {
    const extra = (await this.listBackups()).filter((b) => b.kind === kind).slice(keep);
    if (extra.length === 0) return;
    const tx = db.transaction(STORAGE_KEYS.backupStore, 'readwrite');
    for (const b of extra) tx.objectStore(STORAGE_KEYS.backupStore).delete(b.key);
    await completion(tx);
  }

  /** Backups, newest first. */
  async listBackups(): Promise<BackupInfo[]> {
    const db = await this.db();
    if (!db) return [];
    const store = STORAGE_KEYS.backupStore;
    const all: unknown[] = await request(db.transaction(store, 'readonly').objectStore(store).getAll());
    return all
      .filter(isBackupRecord)
      .map((r) => ({ key: r.key, kind: r.kind, savedAt: r.savedAt, workouts: r.workouts ?? countWorkouts(r.data) }))
      .sort((a, b) => b.savedAt - a.savedAt);
  }

  async readBackup(key: string): Promise<AppData | null> {
    const db = await this.db();
    if (!db) return null;
    const store = STORAGE_KEYS.backupStore;
    const record: unknown = await request(db.transaction(store, 'readonly').objectStore(store).get(key));
    if (!isBackupRecord(record)) return null;
    try {
      return validateData(record.data);
    } catch {
      return null;
    }
  }

  /** Asks the browser not to clear this app's storage under pressure. */
  async requestPersistence(): Promise<boolean> {
    try {
      if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
      return (await navigator.storage?.persist?.()) ?? false;
    } catch {
      return false;
    }
  }
}

function isBackupRecord(v: unknown): v is BackupRecord {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Partial<BackupRecord>;
  return typeof r.key === 'string' && (r.kind === 'daily' || r.kind === 'before-restore') && typeof r.savedAt === 'number';
}

function countWorkouts(data: unknown): number {
  const history = (data as { history?: unknown } | null)?.history;
  return Array.isArray(history) ? history.length : 0;
}

function browserLocalStorage(): KeyValueStore | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

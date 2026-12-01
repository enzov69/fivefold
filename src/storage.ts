// On-device storage.
//
// Primary copy: IndexedDB (each save is one atomic transaction).
// Second copy: localStorage, a different storage engine, written on every save.
// Daily backups: IndexedDB, newest 14 kept, plus a copy before every restore.
//
// Loading never overwrites anything it can't read: a damaged copy is kept aside
// and the next-best copy is used, with a message for the user.

import type { AppData } from './model';
import { validateData } from './model';

const DB_NAME = 'fivefold';
const DB_VERSION = 1;
const MAIN = 'main';
const BACKUPS = 'backups';
const DATA_KEY = 'data';
const MIRROR_KEY = 'fivefold-data';
const MIRROR_BAD_KEY = 'fivefold-data-unreadable';
export const MAX_DAILY_BACKUPS = 14;
export const MAX_RESTORE_COPIES = 5;

export interface BackupRecord {
  key: string;
  kind: 'daily' | 'before-restore';
  savedAt: number;
  data: unknown;
}

export interface BackupInfo {
  key: string;
  kind: BackupRecord['kind'];
  savedAt: number;
  workouts: number;
}

export interface LoadResult {
  data: AppData | null;
  problem: string | null;
}

function promisify<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Save was interrupted.'));
  });
}

export function dayKey(time: number): string {
  const d = new Date(time);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export class Storage {
  private dbPromise: Promise<IDBDatabase | null> | null = null;

  constructor(private readonly idb: IDBFactory | undefined = globalThis.indexedDB,
              private readonly local: globalThis.Storage | undefined = safeLocalStorage()) {}

  private db(): Promise<IDBDatabase | null> {
    if (!this.dbPromise) {
      this.dbPromise = new Promise((resolve) => {
        if (!this.idb) return resolve(null);
        let req: IDBOpenDBRequest;
        try {
          req = this.idb.open(DB_NAME, DB_VERSION);
        } catch {
          return resolve(null);
        }
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(MAIN)) db.createObjectStore(MAIN);
          if (!db.objectStoreNames.contains(BACKUPS)) db.createObjectStore(BACKUPS, { keyPath: 'key' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      });
    }
    return this.dbPromise;
  }

  /** True when the main database is available (it isn't in some private-browsing modes). */
  async available(): Promise<boolean> {
    return (await this.db()) !== null;
  }

  // ---- save

  private lastStamp = 0;

  async save(input: AppData): Promise<void> {
    // Each save is stamped so loading can tell which of the two copies is newer.
    this.lastStamp = Math.max(Date.now(), this.lastStamp + 1, input.savedAt + 1);
    const data: AppData = { ...input, savedAt: this.lastStamp };
    let mirrorOk = false;
    const json = JSON.stringify(data);
    try {
      this.local?.setItem(MIRROR_KEY, json);
      mirrorOk = !!this.local;
    } catch {
      mirrorOk = false; // full or unavailable; the database copy still counts
    }
    const db = await this.db();
    if (!db) {
      if (!mirrorOk) throw new Error('This browser is not letting Fivefold store data.');
      return;
    }
    const tx = db.transaction(MAIN, 'readwrite');
    tx.objectStore(MAIN).put(data, DATA_KEY);
    await done(tx);
  }

  // ---- load

  async load(): Promise<LoadResult> {
    const db = await this.db();
    let primary: unknown = undefined;
    let primaryError = false;
    if (db) {
      try {
        primary = await promisify(db.transaction(MAIN, 'readonly').objectStore(MAIN).get(DATA_KEY));
      } catch {
        primaryError = true;
      }
    }
    let primaryData: AppData | null = null;
    if (primary !== undefined && primary !== null) {
      try {
        primaryData = validateData(primary);
      } catch {
        primaryError = true;
        await this.keepAside(primary);
      }
    }

    const mirror = this.readMirror();
    if (primaryData) {
      // If the app was closed between writing the two copies, the second copy can be newer.
      const newest = mirror.data && mirror.data.savedAt > primaryData.savedAt ? mirror.data : primaryData;
      this.lastStamp = newest.savedAt;
      return { data: newest, problem: null };
    }
    if (mirror.data) {
      this.lastStamp = mirror.data.savedAt;
      return {
        data: mirror.data,
        problem: primaryError
          ? 'Your main data copy could not be read, so Fivefold used its second copy. Nothing should be missing.'
          : null,
      };
    }

    if (primaryError || mirror.damaged) {
      const backups = await this.listBackups();
      for (const b of backups) {
        const data = await this.readBackup(b.key);
        if (data) {
          return {
            data,
            problem: `Your data could not be read, so Fivefold restored the automatic backup from ${new Date(b.savedAt).toLocaleDateString()}. The damaged copy was kept.`,
          };
        }
      }
      return {
        data: null,
        problem: 'Your data could not be read and there was no automatic backup. If you exported a backup, restore it from Settings.',
      };
    }
    return { data: null, problem: null };
  }

  private readMirror(): { data: AppData | null; damaged: boolean } {
    let raw: string | null = null;
    try {
      raw = this.local?.getItem(MIRROR_KEY) ?? null;
    } catch {
      return { data: null, damaged: false };
    }
    if (!raw) return { data: null, damaged: false };
    try {
      return { data: validateData(JSON.parse(raw)), damaged: false };
    } catch {
      try {
        this.local?.setItem(MIRROR_BAD_KEY, raw);
      } catch { /* ignore */ }
      return { data: null, damaged: true };
    }
  }

  private async keepAside(value: unknown): Promise<void> {
    const db = await this.db();
    if (!db) return;
    try {
      const tx = db.transaction(MAIN, 'readwrite');
      tx.objectStore(MAIN).put(value, `unreadable-${Date.now()}`);
      await done(tx);
    } catch { /* best effort */ }
  }

  // ---- backups

  async makeDailyBackupIfNeeded(data: AppData, now = Date.now()): Promise<void> {
    const db = await this.db();
    if (!db) return;
    const key = `daily-${dayKey(now)}`;
    const existing = await promisify(db.transaction(BACKUPS, 'readonly').objectStore(BACKUPS).getKey(key));
    if (existing !== undefined) return;
    const record: BackupRecord = { key, kind: 'daily', savedAt: now, data };
    const tx = db.transaction(BACKUPS, 'readwrite');
    tx.objectStore(BACKUPS).put(record);
    await done(tx);
    const dailies = (await this.listBackups()).filter((b) => b.kind === 'daily');
    const extra = dailies.slice(MAX_DAILY_BACKUPS);
    if (extra.length) {
      const tx2 = db.transaction(BACKUPS, 'readwrite');
      for (const b of extra) tx2.objectStore(BACKUPS).delete(b.key);
      await done(tx2);
    }
  }

  async savePreRestoreCopy(data: AppData, now = Date.now()): Promise<void> {
    const db = await this.db();
    if (!db) throw new Error('Backups are unavailable in this browser.');
    const record: BackupRecord = { key: `before-restore-${now}`, kind: 'before-restore', savedAt: now, data };
    const tx = db.transaction(BACKUPS, 'readwrite');
    tx.objectStore(BACKUPS).put(record);
    await done(tx);
    const extra = (await this.listBackups()).filter((b) => b.kind === 'before-restore').slice(MAX_RESTORE_COPIES);
    if (extra.length) {
      const tx2 = db.transaction(BACKUPS, 'readwrite');
      for (const b of extra) tx2.objectStore(BACKUPS).delete(b.key);
      await done(tx2);
    }
  }

  /** Backups, newest first. */
  async listBackups(): Promise<BackupInfo[]> {
    const db = await this.db();
    if (!db) return [];
    const all = (await promisify(db.transaction(BACKUPS, 'readonly').objectStore(BACKUPS).getAll())) as BackupRecord[];
    return all
      .map((r) => ({
        key: r.key,
        kind: r.kind,
        savedAt: r.savedAt,
        workouts: Array.isArray((r.data as { history?: unknown[] } | null)?.history)
          ? (r.data as { history: unknown[] }).history.length
          : 0,
      }))
      .sort((a, b) => b.savedAt - a.savedAt);
  }

  async readBackup(key: string): Promise<AppData | null> {
    const db = await this.db();
    if (!db) return null;
    const record = (await promisify(db.transaction(BACKUPS, 'readonly').objectStore(BACKUPS).get(key))) as BackupRecord | undefined;
    if (!record) return null;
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

function safeLocalStorage(): globalThis.Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

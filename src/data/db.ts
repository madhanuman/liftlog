import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Session } from '../types';

interface LiftLogDB extends DBSchema {
  kv: { key: string; value: unknown };
  sessions: { key: string; value: Session };
  images: { key: string; value: Blob };
}

let dbp: Promise<IDBPDatabase<LiftLogDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<LiftLogDB>> {
  if (!dbp) {
    dbp = openDB<LiftLogDB>('liftlog', 1, {
      upgrade(db) {
        db.createObjectStore('kv');
        db.createObjectStore('sessions', { keyPath: 'id' });
        db.createObjectStore('images');
      },
    });
  }
  return dbp;
}

export const kv = {
  async get<T>(key: string): Promise<T | undefined> {
    return (await (await getDB()).get('kv', key)) as T | undefined;
  },
  async set(key: string, value: unknown): Promise<void> {
    await (await getDB()).put('kv', value, key);
  },
  async del(key: string): Promise<void> {
    await (await getDB()).delete('kv', key);
  },
};

export const sessionsDb = {
  async all(): Promise<Session[]> {
    return (await getDB()).getAll('sessions');
  },
  async put(s: Session): Promise<void> {
    await (await getDB()).put('sessions', s);
  },
  async remove(id: string): Promise<void> {
    await (await getDB()).delete('sessions', id);
  },
  async replaceAll(list: Session[]): Promise<void> {
    const db = await getDB();
    const tx = db.transaction('sessions', 'readwrite');
    await tx.store.clear();
    for (const s of list) await tx.store.put(s);
    await tx.done;
  },
};

export const imagesDb = {
  async get(path: string): Promise<Blob | undefined> {
    return (await getDB()).get('images', path);
  },
  async put(path: string, blob: Blob): Promise<void> {
    await (await getDB()).put('images', blob, path);
  },
  async keys(): Promise<string[]> {
    return (await (await getDB()).getAllKeys('images')) as string[];
  },
  async remove(path: string): Promise<void> {
    await (await getDB()).delete('images', path);
  },
};

import type { BackupFile } from '../types';
import { parseBackup } from '../lib/backupFormat';
import { blobToBase64, getSha, getTextFile, GitHubError, putFile, utf8ToBase64 } from './github';
import { imagesDb, kv } from './db';

export const BACKUP_PATH = 'data/liftlog.json';
const LS_TOKEN = 'liftlog.token';
const LS_META = 'liftlog.backup';

export type BackupState = 'off' | 'ok' | 'pending' | 'saving' | 'error' | 'conflict';

export interface BackupStatus {
  state: BackupState;
  pending: number;
  lastAt: number | null;
  error: string | null;
  remoteUpdatedAt: string | null;
  tokenExpires: string | null;
}

interface Meta {
  pending: number;
  lastAt: number | null;
  syncedUpdatedAt: string | null;
  tokenExpires: string | null;
}

function readMeta(): Meta {
  try {
    return { pending: 0, lastAt: null, syncedUpdatedAt: null, tokenExpires: null, ...JSON.parse(localStorage.getItem(LS_META) ?? '{}') };
  } catch {
    return { pending: 0, lastAt: null, syncedUpdatedAt: null, tokenExpires: null };
  }
}

export function getToken(): string | null {
  return localStorage.getItem(LS_TOKEN) || null;
}

export function setToken(token: string | null, expires: string | null = null): void {
  if (token) localStorage.setItem(LS_TOKEN, token.trim());
  else localStorage.removeItem(LS_TOKEN);
  backup.patchMeta({ tokenExpires: token ? expires : null });
}

type Snapshot = () => Promise<BackupFile>;

class BackupManager {
  private meta: Meta = readMeta();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private again = false;
  private snapshot: Snapshot | null = null;
  private repo = () => 'madhanuman/liftlog-data';
  private listeners = new Set<() => void>();
  status: BackupStatus = this.compute('ok');

  init(snapshot: Snapshot, repo: () => string): void {
    this.snapshot = snapshot;
    this.repo = repo;
    this.status = this.compute(this.meta.pending ? 'pending' : 'ok');
    window.addEventListener('online', () => {
      if (this.meta.pending || this.status.state === 'error') this.schedule(1000);
    });
    if (this.meta.pending) this.schedule(3000);
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private compute(state: BackupState, error: string | null = null, remoteUpdatedAt: string | null = null): BackupStatus {
    return {
      state: getToken() ? state : 'off',
      pending: this.meta.pending,
      lastAt: this.meta.lastAt,
      error,
      remoteUpdatedAt,
      tokenExpires: this.meta.tokenExpires,
    };
  }

  private set(state: BackupState, error: string | null = null, remoteUpdatedAt: string | null = null): void {
    this.status = this.compute(state, error, remoteUpdatedAt);
    this.listeners.forEach((fn) => fn());
  }

  patchMeta(p: Partial<Meta>): void {
    this.meta = { ...this.meta, ...p };
    localStorage.setItem(LS_META, JSON.stringify(this.meta));
    this.set(this.status.state === 'off' ? (this.meta.pending ? 'pending' : 'ok') : this.status.state, this.status.error, this.status.remoteUpdatedAt);
  }

  /** Nach einer Änderung: zählen und mit 10 s Debounce sichern. */
  markDirty(delayMs = 10_000): void {
    this.patchMeta({ pending: this.meta.pending + 1 });
    if (this.status.state !== 'saving' && this.status.state !== 'conflict') this.set('pending');
    this.schedule(delayMs);
  }

  /** Stand gilt als gesichert (z.B. nach Laden des Backups). */
  markSynced(updatedAt: string): void {
    this.patchMeta({ pending: 0, syncedUpdatedAt: updatedAt, lastAt: Date.now() });
    this.set('ok');
  }

  schedule(ms: number): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.run();
    }, ms);
  }

  async run(force = false): Promise<void> {
    if (this.running) {
      this.again = true;
      return;
    }
    const token = getToken();
    if (!token || !this.snapshot) {
      this.set('off');
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.set('pending');
      return;
    }
    this.running = true;
    this.set('saving');
    try {
      const repo = this.repo();
      const snap = await this.snapshot();
      const remote = await getTextFile(token, repo, BACKUP_PATH);
      let sha: string | null = null;
      if (remote) {
        sha = remote.sha;
        let remoteUpdatedAt: string | null = null;
        try {
          remoteUpdatedAt = parseBackup(remote.text).updatedAt;
        } catch {
          remoteUpdatedAt = null;
        }
        const foreign = remoteUpdatedAt && remoteUpdatedAt !== this.meta.syncedUpdatedAt;
        if (!force && foreign && remoteUpdatedAt! > snap.updatedAt) {
          this.set('conflict', 'Backup auf GitHub ist neuer als dieses Gerät', remoteUpdatedAt);
          return;
        }
      }
      await this.uploadPendingImages(token, repo);
      await putFile(token, repo, BACKUP_PATH, utf8ToBase64(JSON.stringify(snap, null, 1)), `Backup ${snap.updatedAt.slice(0, 16).replace('T', ' ')}`, sha);
      this.meta = { ...this.meta, pending: 0, lastAt: Date.now(), syncedUpdatedAt: snap.updatedAt };
      localStorage.setItem(LS_META, JSON.stringify(this.meta));
      this.set('ok');
    } catch (e) {
      const msg = e instanceof GitHubError ? e.message : e instanceof Error ? e.message : 'Unbekannter Fehler';
      if (e instanceof GitHubError && e.status === 0) this.set('pending');
      else this.set('error', msg);
    } finally {
      this.running = false;
      if (this.again) {
        this.again = false;
        this.schedule(2000);
      }
    }
  }

  async queueUpload(path: string): Promise<void> {
    const list = (await kv.get<string[]>('pendingUploads')) ?? [];
    if (!list.includes(path)) list.push(path);
    await kv.set('pendingUploads', list);
  }

  private async uploadPendingImages(token: string, repo: string): Promise<void> {
    const list = (await kv.get<string[]>('pendingUploads')) ?? [];
    for (const path of [...list]) {
      const blob = await imagesDb.get(path);
      if (blob) {
        const sha = await getSha(token, repo, path);
        await putFile(token, repo, path, await blobToBase64(blob), `Bild ${path}`, sha);
      }
      list.splice(list.indexOf(path), 1);
      await kv.set('pendingUploads', list);
    }
  }
}

export const backup = new BackupManager();

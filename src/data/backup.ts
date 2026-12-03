import type { BackupFile } from '../types';
import { parseBackup } from '../lib/backupFormat';
import { blobToBase64, getSha, getTextFile, GitHubError, putFile, utf8ToBase64 } from './github';
import { imagesDb, kv } from './db';

export const BACKUP_PATH = 'data/liftlog.json';
const LS_TOKEN = 'liftlog.token';
const LS_META = 'liftlog.backup';

export type BackupState = 'off' | 'ok' | 'pending' | 'saving' | 'error';

export interface BackupStatus {
  state: BackupState;
  pending: number;
  lastAt: number | null;
  error: string | null;
  tokenExpires: string | null;
}

interface Meta {
  pending: number;
  lastAt: number | null;
  /** `updatedAt` des Stands auf GitHub, den dieses Gerät zuletzt kannte (geschrieben oder übernommen) */
  syncedUpdatedAt: string | null;
  tokenExpires: string | null;
  /** nächstes Sichern überschreibt GitHub, statt zusammenzuführen (Import, «Neu anfangen») */
  overwrite: boolean;
}

const EMPTY_META: Meta = { pending: 0, lastAt: null, syncedUpdatedAt: null, tokenExpires: null, overwrite: false };

function readMeta(): Meta {
  try {
    return { ...EMPTY_META, ...JSON.parse(localStorage.getItem(LS_META) ?? '{}') };
  } catch {
    return { ...EMPTY_META };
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

/** Zeitstempel jetzt, aber sicher später als die gegebenen (andere Geräte vergleichen ihn). */
export function stampAfter(...after: (string | null | undefined)[]): string {
  let t = Date.now();
  for (const a of after) {
    const p = a ? Date.parse(a) : NaN;
    if (Number.isFinite(p) && p >= t) t = p + 1;
  }
  return new Date(t).toISOString();
}

type Snapshot = () => Promise<BackupFile>;
/** Fremden GitHub-Stand in die lokalen Daten übernehmen. `remoteBehind`: GitHub fehlt etwas von hier. */
type Merge = (remote: BackupFile) => Promise<{ remoteBehind: boolean }>;

export class BackupManager {
  private meta: Meta = readMeta();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private again = false;
  private snapshot: Snapshot | null = null;
  private merge: Merge | null = null;
  private repo = () => 'madhanuman/liftlog-data';
  private listeners = new Set<() => void>();
  status: BackupStatus = this.compute('ok');

  init(snapshot: Snapshot, repo: () => string, merge: Merge): void {
    this.snapshot = snapshot;
    this.repo = repo;
    this.merge = merge;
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

  private compute(state: BackupState, error: string | null = null): BackupStatus {
    return {
      state: getToken() ? state : 'off',
      pending: this.meta.pending,
      lastAt: this.meta.lastAt,
      error,
      tokenExpires: this.meta.tokenExpires,
    };
  }

  private set(state: BackupState, error: string | null = null): void {
    this.status = this.compute(state, error);
    this.listeners.forEach((fn) => fn());
  }

  patchMeta(p: Partial<Meta>): void {
    this.meta = { ...this.meta, ...p };
    localStorage.setItem(LS_META, JSON.stringify(this.meta));
    this.set(this.status.state === 'off' ? (this.meta.pending ? 'pending' : 'ok') : this.status.state, this.status.error);
  }

  /** Nach einer Änderung: zählen und mit 10 s Debounce sichern. */
  markDirty(delayMs = 10_000): void {
    this.patchMeta({ pending: this.meta.pending + 1 });
    if (this.status.state !== 'saving') this.set('pending');
    this.schedule(delayMs);
  }

  /** Stand gilt als gesichert (z.B. nach Laden des Backups). */
  markSynced(updatedAt: string): void {
    this.patchMeta({ pending: 0, syncedUpdatedAt: updatedAt, lastAt: Date.now() });
    this.set('ok');
  }

  /** Das nächste Sichern überschreibt den GitHub-Stand, statt ihn zu übernehmen. */
  overwriteNext(): void {
    this.patchMeta({ overwrite: true });
  }

  schedule(ms: number): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.run();
    }, ms);
  }

  /**
   * Sichern: GitHub-Stand lesen, fremde Änderungen (anderes Gerät) zuerst übernehmen,
   * dann den zusammengeführten Stand hochladen. Ist nichts neu, gibt es keinen Commit.
   */
  async run(): Promise<void> {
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
    const startPending = this.meta.pending;
    try {
      const repo = this.repo();
      const remote = await getTextFile(token, repo, BACKUP_PATH);
      let remoteFile: BackupFile | null = null;
      if (remote) {
        try {
          remoteFile = parseBackup(remote.text);
        } catch {
          remoteFile = null; // unlesbar: wird überschrieben, die Git-Historie behält die alte Version
        }
      }
      const overwrite = this.meta.overwrite;
      let needUpload = startPending > 0 || !remoteFile || overwrite;
      if (!overwrite && remoteFile && remoteFile.updatedAt !== this.meta.syncedUpdatedAt && this.merge) {
        const r = await this.merge(remoteFile);
        needUpload = needUpload || r.remoteBehind;
      }
      if (!needUpload) {
        this.done(startPending, remoteFile!.updatedAt);
        return;
      }
      await this.uploadPendingImages(token, repo);
      const snap = await this.snapshot();
      // immer neuer als der Stand auf GitHub, damit andere Geräte die Änderung erkennen
      const file: BackupFile = { ...snap, updatedAt: stampAfter(snap.updatedAt, remoteFile?.updatedAt) };
      const label = new Date().toISOString().slice(0, 16).replace('T', ' ');
      await putFile(token, repo, BACKUP_PATH, utf8ToBase64(JSON.stringify(file, null, 1)), `Backup ${label}`, remote?.sha ?? null);
      this.done(startPending, file.updatedAt);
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

  /** Erfolgreich abgeglichen. Änderungen während des Sicherns bleiben offen und werden gleich nachgeholt. */
  private done(startPending: number, syncedUpdatedAt: string): void {
    this.patchMeta({ pending: Math.max(0, this.meta.pending - startPending), lastAt: Date.now(), syncedUpdatedAt, overwrite: false });
    this.set(this.meta.pending ? 'pending' : 'ok');
    if (this.meta.pending) this.again = true;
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

// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackupManager, setToken, stampAfter } from './backup';
import { base64ToUtf8, utf8ToBase64 } from './github';
import { buildBackup } from '../lib/backupFormat';
import { DEFAULT_SETTINGS, type BackupFile, type Plan } from '../types';

const plan: Plan = { version: 1, cycle: [], finishImage: null, exercises: [], workouts: [] };
const snap = (updatedAt: string): BackupFile => buildBackup(plan, DEFAULT_SETTINGS, [], updatedAt);

/** Nachgebautes GitHub: eine Datei, PUT nur mit passendem sha. */
function fakeGitHub(initial: BackupFile | null, opts: { status?: number; offline?: boolean } = {}) {
  let file: { sha: string; text: string } | null = initial ? { sha: 'sha0', text: JSON.stringify(initial) } : null;
  let n = 0;
  const puts: { sha?: string; file: BackupFile }[] = [];
  const fetchMock = vi.fn(async (_url: string, init: RequestInit = {}) => {
    if (opts.offline) throw new TypeError('Failed to fetch');
    if (opts.status) return new Response('{"message":"Bad credentials"}', { status: opts.status });
    if (init.method === 'PUT') {
      const body = JSON.parse(init.body as string) as { sha?: string; content: string };
      if ((file?.sha ?? undefined) !== body.sha) return new Response('{}', { status: 409 });
      file = { sha: `sha${++n}`, text: base64ToUtf8(body.content) };
      puts.push({ sha: body.sha, file: JSON.parse(file.text) as BackupFile });
      return Response.json({ content: { sha: file.sha } });
    }
    if (!file) return new Response('{}', { status: 404 });
    return Response.json({ sha: file.sha, content: utf8ToBase64(file.text), size: file.text.length });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { puts, fetchMock };
}

function manager(local: BackupFile, merge = vi.fn(async () => ({ remoteBehind: false }))) {
  const m = new BackupManager();
  m.init(async () => local, () => 'owner/liftlog-data', merge);
  return { m, merge };
}

beforeEach(() => {
  localStorage.clear();
  setToken('github_pat_test');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Backup-Ablauf', () => {
  it('erstes Backup: Datei anlegen (ohne sha)', async () => {
    const gh = fakeGitHub(null);
    const { m } = manager(snap('2026-12-01T10:00:00.000Z'));
    m.patchMeta({ pending: 1 });
    await m.run();
    expect(gh.puts).toHaveLength(1);
    expect(gh.puts[0].sha).toBeUndefined();
    expect(m.status).toMatchObject({ state: 'ok', pending: 0 });
  });

  it('nichts geändert und GitHub unverändert: kein Commit', async () => {
    const remote = snap('2026-12-01T10:00:00.000Z');
    const gh = fakeGitHub(remote);
    const { m, merge } = manager(snap('2026-12-01T10:00:00.000Z'));
    m.patchMeta({ syncedUpdatedAt: remote.updatedAt });
    await m.run();
    expect(gh.puts).toHaveLength(0);
    expect(merge).not.toHaveBeenCalled();
    expect(m.status.state).toBe('ok');
  });

  it('fremder Stand (anderes Gerät) wird zuerst übernommen, dann gesichert', async () => {
    const remote = snap('2026-12-05T10:00:00.000Z');
    const gh = fakeGitHub(remote);
    const { m, merge } = manager(snap('2026-12-01T10:00:00.000Z'));
    m.patchMeta({ pending: 2, syncedUpdatedAt: '2026-11-30T10:00:00.000Z' });
    await m.run();
    expect(merge).toHaveBeenCalledWith(expect.objectContaining({ updatedAt: remote.updatedAt }));
    expect(gh.puts).toHaveLength(1);
    expect(gh.puts[0].sha).toBe('sha0');
    expect(gh.puts[0].file.updatedAt > remote.updatedAt).toBe(true);
  });

  it('fremder Stand ohne eigene Änderungen: übernehmen ohne Commit', async () => {
    const remote = snap('2026-12-05T10:00:00.000Z');
    const gh = fakeGitHub(remote);
    const { m, merge } = manager(snap('2026-12-01T10:00:00.000Z'));
    await m.run();
    expect(merge).toHaveBeenCalledTimes(1);
    expect(gh.puts).toHaveLength(0);
    await m.run();
    expect(merge).toHaveBeenCalledTimes(1); // jetzt bekannt
  });

  it('GitHub fehlt etwas von hier: nach dem Übernehmen hochladen', async () => {
    const gh = fakeGitHub(snap('2026-12-05T10:00:00.000Z'));
    const { m } = manager(snap('2026-12-01T10:00:00.000Z'), vi.fn(async () => ({ remoteBehind: true })));
    await m.run();
    expect(gh.puts).toHaveLength(1);
  });

  it('Import / «Neu anfangen»: überschreibt ohne Zusammenführen', async () => {
    const gh = fakeGitHub(snap('2026-12-05T10:00:00.000Z'));
    const { m, merge } = manager(snap('2026-12-06T10:00:00.000Z'));
    m.overwriteNext();
    await m.run();
    expect(merge).not.toHaveBeenCalled();
    expect(gh.puts).toHaveLength(1);
    gh.puts.length = 0;
    m.patchMeta({ pending: 1 });
    await m.run();
    expect(gh.puts).toHaveLength(1); // danach wieder normal (bekannter Stand)
  });

  it('abgelaufener Token: Fehler mit Grund', async () => {
    fakeGitHub(null, { status: 401 });
    const { m } = manager(snap('2026-12-01T10:00:00.000Z'));
    m.patchMeta({ pending: 1 });
    await m.run();
    expect(m.status).toMatchObject({ state: 'error', error: 'Token ungültig oder abgelaufen', pending: 1 });
  });

  it('keine Verbindung: bleibt offen', async () => {
    fakeGitHub(null, { offline: true });
    const { m } = manager(snap('2026-12-01T10:00:00.000Z'));
    m.patchMeta({ pending: 1 });
    await m.run();
    expect(m.status).toMatchObject({ state: 'pending', pending: 1 });
  });

  it('Änderung während des Sicherns bleibt offen und wird nachgeholt', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const gh = fakeGitHub(null);
    const m = new BackupManager();
    let first = true;
    m.init(
      async () => {
        if (first) {
          first = false;
          m.markDirty(60_000); // kommt während des Uploads dazu
        }
        return snap('2026-12-01T10:00:00.000Z');
      },
      () => 'owner/liftlog-data',
      vi.fn(async () => ({ remoteBehind: false })),
    );
    m.patchMeta({ pending: 1 });
    await m.run();
    expect(m.status.pending).toBe(1);
    expect(gh.puts).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(2500);
    await vi.waitFor(() => expect(gh.puts).toHaveLength(2));
    expect(m.status.pending).toBe(0);
  });
});

describe('Zeitstempel', () => {
  it('immer später als der GitHub-Stand, auch bei falsch gehender Uhr', () => {
    expect(stampAfter('2999-01-01T00:00:00.000Z')).toBe('2999-01-01T00:00:00.001Z');
    expect(stampAfter(null, 'kaputt') > '2026').toBe(true);
  });
});

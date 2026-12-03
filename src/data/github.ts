const API = 'https://api.github.com';

export class GitHubError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function reason(status: number, body: string): string {
  if (status === 401) return 'Token ungültig oder abgelaufen';
  if (status === 403) {
    if (/rate limit/i.test(body)) return 'GitHub-Limit erreicht, später nochmals';
    return 'Token hat keine Schreibrechte (Contents: Read and write)';
  }
  if (status === 404) return 'Repo oder Datei nicht gefunden (Token-Zugriff prüfen)';
  if (status === 409 || status === 422) return 'Konflikt beim Schreiben';
  if (status >= 500) return 'GitHub antwortet nicht';
  return `GitHub-Fehler ${status}`;
}

async function gh(token: string, path: string, init: RequestInit = {}, accept = 'application/vnd.github+json'): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      cache: 'no-store',
      headers: {
        Accept: accept,
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new GitHubError(0, 'Keine Verbindung');
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new GitHubError(res.status, reason(res.status, body));
  }
  return res;
}

const enc = (p: string) => p.split('/').map(encodeURIComponent).join('/');

export function utf8ToBase64(str: string): string {
  return bytesToBase64(new TextEncoder().encode(str));
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

export function base64ToUtf8(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export interface RepoCheck {
  canWrite: boolean;
  expires: string | null;
}

export async function checkRepo(token: string, repo: string): Promise<RepoCheck> {
  const res = await gh(token, `/repos/${repo}`);
  const json = (await res.json()) as { permissions?: { push?: boolean } };
  return {
    canWrite: json.permissions?.push !== false,
    expires: res.headers.get('github-authentication-token-expiration'),
  };
}

export interface RemoteFile {
  sha: string;
  text: string;
}

export async function getTextFile(token: string, repo: string, path: string): Promise<RemoteFile | null> {
  try {
    const res = await gh(token, `/repos/${repo}/contents/${enc(path)}`, {}, 'application/vnd.github.object');
    const json = (await res.json()) as { sha: string; content?: string; size: number };
    if (json.content && json.content.length) return { sha: json.sha, text: base64ToUtf8(json.content) };
    const raw = await gh(token, `/repos/${repo}/contents/${enc(path)}`, {}, 'application/vnd.github.raw');
    return { sha: json.sha, text: await raw.text() };
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return null;
    throw e;
  }
}

export async function getSha(token: string, repo: string, path: string): Promise<string | null> {
  try {
    const res = await gh(token, `/repos/${repo}/contents/${enc(path)}`, { method: 'GET' }, 'application/vnd.github.object');
    const json = (await res.json()) as { sha: string };
    return json.sha;
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return null;
    throw e;
  }
}

export async function putFile(token: string, repo: string, path: string, base64: string, message: string, sha: string | null): Promise<string> {
  const res = await gh(token, `/repos/${repo}/contents/${enc(path)}`, {
    method: 'PUT',
    body: JSON.stringify({ message, content: base64, ...(sha ? { sha } : {}) }),
  });
  const json = (await res.json()) as { content: { sha: string } };
  return json.content.sha;
}

export interface DirEntry {
  name: string;
  /** Git-Blob-SHA der Datei */
  sha: string;
}

/** Dateien in einem Ordner mit sha (leer, wenn es ihn nicht gibt). */
export async function listDirEntries(token: string, repo: string, path: string): Promise<DirEntry[]> {
  try {
    const res = await gh(token, `/repos/${repo}/contents/${enc(path)}`);
    const json = (await res.json()) as { name: string; type: string; sha: string }[];
    return Array.isArray(json) ? json.filter((x) => x.type === 'file').map((x) => ({ name: x.name, sha: x.sha })) : [];
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return [];
    throw e;
  }
}

/** Dateinamen in einem Ordner (leer, wenn es ihn nicht gibt). */
export async function listDir(token: string, repo: string, path: string): Promise<string[]> {
  return (await listDirEntries(token, repo, path)).map((x) => x.name);
}

export async function getRawBlob(token: string, repo: string, path: string): Promise<Blob> {
  const res = await gh(token, `/repos/${repo}/contents/${enc(path)}`, {}, 'application/vnd.github.raw');
  return res.blob();
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
}

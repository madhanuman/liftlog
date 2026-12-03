// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { imagesDb, kv } from './db';

// Speicher im RAM statt IndexedDB (fake-indexeddb kann keine Blobs klonen)
vi.mock('./db', () => {
  const kvMap = new Map<string, unknown>();
  const img = new Map<string, Blob>();
  return {
    kv: { get: async (k: string) => kvMap.get(k), set: async (k: string, v: unknown) => void kvMap.set(k, v), del: async (k: string) => void kvMap.delete(k) },
    imagesDb: {
      get: async (p: string) => img.get(p),
      put: async (p: string, b: Blob) => void img.set(p, b),
      keys: async () => [...img.keys()],
      remove: async (p: string) => void img.delete(p),
    },
  };
});
import { refreshChangedImages } from './images';
import { setToken } from './backup';
import { gitBlobSha } from '../lib/gitsha';

const bytes = (t: string) => new TextEncoder().encode(t);

beforeEach(async () => {
  localStorage.clear();
  setToken('github_pat_test');
  // jsdom-Blob kann kein arrayBuffer(): den Blob von fetch/undici nehmen
  vi.stubGlobal('Blob', (await new Response('').blob()).constructor);
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
});

describe('geänderte Bilder', () => {
  it('lädt Bilder neu, deren sha auf GitHub anders ist; wartende Uploads bleiben', async () => {
    await imagesDb.put('images/app/a.webp', new Blob([bytes('alt')]));
    await imagesDb.put('images/app/b.webp', new Blob([bytes('gleich')]));
    await imagesDb.put('images/custom/c.webp', new Blob([bytes('lokal neu')]));
    await kv.set('pendingUploads', ['images/custom/c.webp']);
    const shaNew = await gitBlobSha(bytes('neu'));
    const shaSame = await gitBlobSha(bytes('gleich'));
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/contents/images/app')) return Response.json([{ name: 'a.webp', type: 'file', sha: shaNew }, { name: 'b.webp', type: 'file', sha: shaSame }]);
      if (url.endsWith('/contents/images/custom')) return Response.json([{ name: 'c.webp', type: 'file', sha: 'anders' }]);
      if (url.endsWith('/contents/images/app/a.webp')) return new Response(bytes('neu'));
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await refreshChangedImages();
    await vi.waitFor(async () => {
      const a = await imagesDb.get('images/app/a.webp');
      expect(a && new TextDecoder().decode(new Uint8Array(await a.arrayBuffer()))).toBe('neu');
    });
    const b = await imagesDb.get('images/app/b.webp');
    expect(new TextDecoder().decode(new Uint8Array(await b!.arrayBuffer()))).toBe('gleich');
    const c = await imagesDb.get('images/custom/c.webp');
    expect(new TextDecoder().decode(new Uint8Array(await c!.arrayBuffer()))).toBe('lokal neu');
    expect(fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/b.webp'))).toHaveLength(0);
  });
});

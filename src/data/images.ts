import { useEffect, useState } from 'react';
import { imagesDb } from './db';
import { getRawBlob } from './github';
import { backup, getToken } from './backup';

/** «05_latzug.webp» → images/app/05_latzug.webp, «custom/x.webp» → images/custom/x.webp */
export function imagePath(file: string): string {
  return file.includes('/') ? `images/${file}` : `images/app/${file}`;
}

const urls = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
const failed = new Set<string>();
const listeners = new Set<() => void>();
let repoName = 'madhanuman/liftlog-data';

export function setImageRepo(repo: string): void {
  repoName = repo;
}

export function imageRepo(): string {
  return repoName;
}

export function retryFailedImages(): void {
  failed.clear();
  listeners.forEach((fn) => fn());
}

export function cachedImageUrl(file: string | null | undefined): string | null {
  return file ? urls.get(imagePath(file)) ?? null : null;
}

export function loadImage(file: string): Promise<string | null> {
  const path = imagePath(file);
  const hit = urls.get(path);
  if (hit) return Promise.resolve(hit);
  const running = inflight.get(path);
  if (running) return running;
  const p = (async () => {
    try {
      const stored = await imagesDb.get(path);
      if (stored) {
        const u = URL.createObjectURL(stored);
        urls.set(path, u);
        return u;
      }
      const token = getToken();
      if (!token || failed.has(path) || navigator.onLine === false) return null;
      const blob = await getRawBlob(token, repoName, path);
      await imagesDb.put(path, blob);
      const u = URL.createObjectURL(blob);
      urls.set(path, u);
      return u;
    } catch {
      failed.add(path);
      return null;
    } finally {
      inflight.delete(path);
    }
  })();
  inflight.set(path, p);
  return p;
}

export function useImage(file: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(() => cachedImageUrl(file));
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((t) => t + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  useEffect(() => {
    let alive = true;
    if (!file) {
      setUrl(null);
      return;
    }
    setUrl(cachedImageUrl(file));
    loadImage(file).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [file, tick]);
  return url;
}

/** Alle Bilder einmal laden, damit sie offline im Gym da sind. */
export async function prefetchImages(files: (string | null | undefined)[]): Promise<void> {
  const list = [...new Set(files.filter((f): f is string => !!f))];
  const queue = [...list];
  const worker = async () => {
    while (queue.length) await loadImage(queue.shift()!);
  };
  await Promise.all([worker(), worker(), worker()]);
}

/** Eigenes Bild: lokal speichern und zum Upload vormerken. */
export async function storeCustomImage(file: string, blob: Blob): Promise<void> {
  const path = imagePath(file);
  await imagesDb.put(path, blob);
  const old = urls.get(path);
  if (old) URL.revokeObjectURL(old);
  urls.set(path, URL.createObjectURL(blob));
  failed.delete(path);
  await backup.queueUpload(path);
  listeners.forEach((fn) => fn());
}

/** Foto verkleinern: max. 1200 px, WebP q 0.8 (Fallback JPEG). */
export async function resizeImage(file: File, max = 1200): Promise<{ blob: Blob; ext: 'webp' | 'jpg' }> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const toBlob = (type: string) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, 0.8));
  const webp = await toBlob('image/webp');
  if (webp && webp.type === 'image/webp') return { blob: webp, ext: 'webp' };
  const jpg = await toBlob('image/jpeg');
  return { blob: jpg!, ext: 'jpg' };
}

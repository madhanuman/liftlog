import { useEffect, useState } from 'react';
import { kv } from './db';
import { listDir } from './github';
import { getToken } from './backup';
import { imageRepo, prefetchImages } from './images';
import { pickGreeting } from '../lib/greeting';

/** Begrüssungsbilder: alle «hello_…» in images/app von liftlog-data. */
const PATTERN = /^hello_.+\.(webp|png|jpe?g)$/i;
const KV_KEY = 'greetings';
const LAST_KEY = 'liftlog.greetLast';

let list: string[] = [];
let loaded = false;
let refreshed = false;
const listeners = new Set<() => void>();

async function ensure(): Promise<void> {
  if (!loaded) {
    loaded = true;
    list = (await kv.get<string[]>(KV_KEY)) ?? [];
    listeners.forEach((fn) => fn());
  }
  const token = getToken();
  if (refreshed || !token || navigator.onLine === false) return;
  refreshed = true;
  try {
    const names = (await listDir(token, imageRepo(), 'images/app')).filter((n) => PATTERN.test(n)).sort();
    if (names.join('|') !== list.join('|')) {
      list = names;
      await kv.set(KV_KEY, names);
      listeners.forEach((fn) => fn());
    }
    void prefetchImages(names);
  } catch {
    refreshed = false;
  }
}

/** Bei jedem Öffnen von Home ein neues Bild. */
export function useGreetingImage(): string | null {
  const [file, setFile] = useState<string | null>(() => pickGreeting(list, localStorage.getItem(LAST_KEY), Math.random, new Date().getHours()));
  useEffect(() => {
    const fn = () => setFile((f) => (f && list.includes(f) ? f : pickGreeting(list, localStorage.getItem(LAST_KEY), Math.random, new Date().getHours())));
    listeners.add(fn);
    void ensure();
    return () => {
      listeners.delete(fn);
    };
  }, []);
  useEffect(() => {
    if (file) localStorage.setItem(LAST_KEY, file);
  }, [file]);
  return file;
}

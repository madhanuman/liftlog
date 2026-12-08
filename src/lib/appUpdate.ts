/**
 * Service Worker anmelden und nach neuen Versionen schauen: beim Start, bei jeder Rückkehr in die App
 * (höchstens einmal pro Minute) und alle 15 Min. Was dann passiert, entscheidet lib/update.ts.
 */
import { useSyncExternalStore } from 'react';
import { calmScreen, createUpdater, shouldCheck, type Banner } from './update';

export const BUILD = __BUILD__;

/** Merkt sich vor dem Neuladen die alte Version: danach «Neue Version installiert» oder, falls gleich, kein zweiter Versuch */
const FROM_KEY = 'liftlog.updateFrom';
const PERIOD_MS = 15 * 60_000;

interface AppState {
  active: unknown;
  finish: unknown;
  backup: { state: string };
}

let reg: ServiceWorkerRegistration | null = null;
let lastCheck: number | null = null;
let getApp: (() => AppState) | null = null;
/** Letzter Versuch hat nicht gewechselt: nur noch auf Knopfdruck, damit es nicht immer wieder neu lädt */
let autoBlocked = false;

function typing(): boolean {
  const el = document.activeElement as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

const updater = createUpdater({
  ctx: () => {
    const s = getApp?.();
    return {
      training: !!(s?.active || s?.finish),
      editing: autoBlocked || typing() || !!document.querySelector('.overlay') || s?.backup.state === 'saving',
      calm: calmScreen(window.location.hash),
      hidden: document.visibilityState === 'hidden',
    };
  },
  apply,
  later: (fn, ms) => void setTimeout(fn, ms),
});

/** Wartende Version aktivieren; sobald sie die Seite übernimmt, neu laden */
function apply(): void {
  sessionStorage.setItem(FROM_KEY, BUILD.time);
  let done = false;
  const reload = () => {
    if (done) return;
    done = true;
    window.location.reload();
  };
  const waiting = reg?.waiting;
  if (!waiting) return reload();
  navigator.serviceWorker.addEventListener('controllerchange', reload);
  waiting.postMessage({ type: 'SKIP_WAITING' });
  setTimeout(reload, 5000); // falls der Wechsel nicht gemeldet wird
}

function watch(r: ServiceWorkerRegistration): void {
  const track = (sw: ServiceWorker | null) => {
    // erste Installation ist kein Update
    if (!sw || !navigator.serviceWorker.controller) return;
    updater.found();
    sw.addEventListener('statechange', () => {
      if (sw.state === 'installed' && r.waiting) updater.ready();
      else if (sw.state === 'redundant' && !r.waiting) updater.failed();
    });
  };
  r.addEventListener('updatefound', () => track(r.installing));
  track(r.installing);
  if (r.waiting && navigator.serviceWorker.controller) updater.ready();
}

export type CheckResult = 'new' | 'latest' | 'offline' | 'unsupported';

export async function checkForUpdate(): Promise<CheckResult> {
  if (!reg) return 'unsupported';
  if (!navigator.onLine) return 'offline';
  lastCheck = Date.now();
  try {
    await reg.update();
  } catch {
    return 'offline';
  }
  return reg.installing || reg.waiting ? 'new' : 'latest';
}

export function startAppUpdate(get: () => AppState, subscribe: (fn: () => void) => unknown, subscribeRoute: (fn: () => void) => unknown): void {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  getApp = get;
  const from = sessionStorage.getItem(FROM_KEY);
  sessionStorage.removeItem(FROM_KEY);
  autoBlocked = from === BUILD.time;
  if (from && !autoBlocked) updater.justUpdated();

  const base = import.meta.env.BASE_URL;
  navigator.serviceWorker
    .register(`${base}sw.js`, { scope: base, updateViaCache: 'none' })
    .then((r) => {
      reg = r;
      watch(r);
      void checkForUpdate();
    })
    .catch(() => undefined);

  // neu entscheiden, sobald die Ansicht nachgeführt ist (z.B. Dialog nach «Verwerfen» schon zu)
  let queued = false;
  const soon = () => {
    if (queued) return;
    queued = true;
    setTimeout(() => {
      queued = false;
      updater.refresh();
    }, 0);
  };
  subscribe(soon);
  subscribeRoute(soon);
  document.addEventListener('focusin', soon);
  document.addEventListener('focusout', soon);
  document.addEventListener('click', soon);
  document.addEventListener('visibilitychange', () => {
    // sofort: iOS hält die App im Hintergrund bald an
    updater.refresh();
    if (document.visibilityState === 'visible' && shouldCheck(Date.now(), lastCheck)) void checkForUpdate();
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') void checkForUpdate();
  }, PERIOD_MS);
}

export function useUpdateBanner(): Banner | null {
  return useSyncExternalStore(updater.subscribe, updater.banner);
}

export function updateNow(): void {
  autoBlocked = false;
  updater.updateNow();
}

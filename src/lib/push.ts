/**
 * Web Push über den eigenen Push-Server (Ordner push/, Cloudflare Worker).
 * iOS hält Web-Apps im Hintergrund an und erlaubt keine selbst geplanten Mitteilungen.
 * Darum meldet die App beim Pausenstart «Mitteilung um …» und der Server schickt sie pünktlich.
 */
import { createRestPushSync, type PushMessage } from './restPush';
import type { ActiveSession } from './active';
import type { Plan, Settings } from '../types';

/** Adresse des Push-Servers (Cloudflare Worker, siehe Actions → «Push-Server»). VITE_PUSH_URL überschreibt sie (leer: Funktion ausgeblendet). */
export const PUSH_URL: string = import.meta.env.VITE_PUSH_URL ?? 'https://liftlog-push.liftlog-a4ba09.workers.dev';
const KEY_LS = 'liftlog.pushKey';

export function pushConfigured(): boolean {
  return PUSH_URL !== '';
}

/** Nur in der App vom Home-Bildschirm (iOS 16.4+) oder in Desktop-Browsern */
export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function notificationsDenied(): boolean {
  return typeof Notification !== 'undefined' && Notification.permission === 'denied';
}

let keyCache: string | null = null;

/** Öffentlicher Schlüssel des Servers; vorab laden, damit das Abo im Klick ohne Netz-Wartezeit startet */
export async function prefetchKey(): Promise<string | null> {
  if (keyCache || !pushConfigured()) return keyCache;
  try {
    const r = await fetch(`${PUSH_URL}/key`, { cache: 'no-store' });
    const { key } = (await r.json()) as { key?: unknown };
    keyCache = typeof key === 'string' ? key : null;
  } catch {
    keyCache = null;
  }
  return keyCache;
}

function keyBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const std = b64url.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(std.padEnd(Math.ceil(std.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  try {
    return (await (await registration())?.pushManager.getSubscription()) ?? null;
  } catch {
    return null;
  }
}

/** Direkt im Klick aufrufen: iOS fragt nur nach einer Nutzeraktion nach der Erlaubnis. */
export async function subscribePush(): Promise<'ok' | 'denied' | 'unsupported' | 'offline' | 'error'> {
  if (!pushSupported() || !pushConfigured()) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';
  try {
    const key = await prefetchKey();
    if (!key) return 'offline';
    const reg = await registration();
    if (!reg) return 'error';
    let sub = await reg.pushManager.getSubscription();
    // neuer Server-Schlüssel: altes Abo gilt nicht mehr
    if (sub && localStorage.getItem(KEY_LS) !== key) {
      await sub.unsubscribe();
      sub = null;
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
    localStorage.setItem(KEY_LS, key);
    return 'ok';
  } catch {
    return 'error';
  }
}

export async function unsubscribePush(): Promise<void> {
  await (await currentSubscription())?.unsubscribe().catch(() => false);
}

/** laufende Nummer: Der Server ignoriert ältere Anfragen, die nach neueren ankommen (schnelles ±15) */
let lastV = 0;
const nextV = () => (lastV = Math.max(Date.now(), lastV + 1));

async function post(path: string, extra: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const sub = await currentSubscription();
  if (!sub) return null;
  try {
    // Text statt JSON: einfache Anfrage ohne Vorab-OPTIONS. keepalive: geht auch raus, wenn die App gerade in den Hintergrund wechselt.
    const r = await fetch(`${PUSH_URL}${path}`, { method: 'POST', body: JSON.stringify({ subscription: sub.toJSON(), ...extra }), keepalive: true });
    return r.ok ? ((await r.json()) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function schedulePush(messages: PushMessage[]): Promise<boolean> {
  // «in ms ab jetzt» statt Uhrzeit: Der Server rechnet mit seiner Uhr, eine falsch gehende Handy-Uhr stört nicht
  const now = Date.now();
  const rel = messages.map(({ at, ...m }) => ({ ...m, in: at - now }));
  return (await post('/schedule', { messages: rel, v: nextV() })) != null;
}

export async function cancelPush(): Promise<boolean> {
  return (await post('/cancel', { v: nextV() })) != null;
}

/** Letzte Antwort des Push-Dienstes (201 = angenommen) */
export async function pushStatus(): Promise<{ status: number; at: number } | null> {
  const r = await post('/status', {});
  return (r?.last as { status: number; at: number } | null | undefined) ?? null;
}

export const TEST_DELAY_MS = 5000;

export function testPush(): Promise<boolean> {
  return schedulePush([{ at: Date.now() + TEST_DELAY_MS, title: 'LiftLog', body: 'So meldet sich LiftLog, wenn die Pause vorbei ist.', tag: 'test' }]);
}

/** Gezeigte Mitteilungen wegräumen, sobald die App wieder offen ist */
async function clearShown(): Promise<void> {
  try {
    for (const n of (await (await registration())?.getNotifications()) ?? []) n.close();
  } catch {
    // ältere Browser
  }
}

interface AppState {
  active: ActiveSession | null;
  plan: Plan;
  settings: Settings;
}

/** Einmal beim Start: plant und sagt ab, wenn sich Training oder Sichtbarkeit ändern */
export function startRestPush(get: () => AppState, subscribe: (fn: () => void) => unknown): void {
  if (!pushConfigured() || !pushSupported()) return;
  const sync = createRestPushSync({
    schedule: schedulePush,
    cancel: cancelPush,
    visible: () => document.visibilityState === 'visible',
    enabled: () => get().settings.restPush,
    now: Date.now,
  });
  const run = () => {
    const s = get();
    sync(s.active, s.plan);
  };
  subscribe(run);
  document.addEventListener('visibilitychange', () => {
    run();
    if (document.visibilityState === 'visible') void clearShown();
  });
  run();
}

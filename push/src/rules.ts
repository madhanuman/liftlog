/** Eingaben prüfen: nur Abos bekannter Push-Dienste, wenige kurze Nachrichten in naher Zukunft. */
import { fromB64url, type Subscription } from './webpush';

export const MAX_AHEAD_MS = 20 * 60_000;
const MAX_PAST_MS = 60_000;
const MAX_MESSAGES = 3;

const PUSH_HOSTS = new Set(['web.push.apple.com', 'fcm.googleapis.com', 'updates.push.services.mozilla.com', 'push.services.mozilla.com']);
const isPushHost = (host: string) => PUSH_HOSTS.has(host) || host.endsWith('.notify.windows.com');

export interface Message {
  at: number;
  title: string;
  body: string;
  tag?: string;
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

function keyLength(s: unknown): number {
  if (typeof s !== 'string' || !/^[\w-]+={0,2}$/.test(s)) return -1;
  return fromB64url(s.replace(/=+$/, '')).length;
}

export function parseSubscription(x: unknown): Subscription {
  if (!isObj(x) || typeof x.endpoint !== 'string' || x.endpoint.length > 1000 || !isObj(x.keys)) throw new Error('Abo ungültig');
  const url = new URL(x.endpoint);
  if (url.protocol !== 'https:' || !isPushHost(url.hostname)) throw new Error('Push-Dienst nicht erlaubt');
  const { p256dh, auth } = x.keys;
  if (keyLength(p256dh) !== 65 || keyLength(auth) !== 16) throw new Error('Abo-Schlüssel ungültig');
  return { endpoint: x.endpoint, keys: { p256dh: p256dh as string, auth: auth as string } };
}

/** Zeiten kommen als «in ms ab jetzt» und werden mit der Server-Uhr umgerechnet (Handy-Uhr egal). */
export function parseMessages(x: unknown, now: number): Message[] {
  if (!Array.isArray(x) || x.length === 0 || x.length > MAX_MESSAGES) throw new Error('Nachrichten ungültig');
  return x
    .map((m): Message => {
      if (!isObj(m) || typeof m.in !== 'number' || !Number.isFinite(m.in)) throw new Error('Zeit ungültig');
      if (m.in > MAX_AHEAD_MS || m.in < -MAX_PAST_MS) throw new Error('Zeit ausserhalb');
      if (typeof m.title !== 'string' || !m.title || typeof m.body !== 'string') throw new Error('Text ungültig');
      const out: Message = { at: now + m.in, title: m.title.slice(0, 60), body: m.body.slice(0, 160) };
      if (typeof m.tag === 'string' && m.tag) out.tag = m.tag.slice(0, 32);
      return out;
    })
    .sort((a, b) => a.at - b.at);
}

/** fällig: geplant bis 1 s nach jetzt (der Wecker darf knapp zu früh kommen) */
export function dueSplit(queue: Message[], now: number): { due: Message[]; later: Message[] } {
  return { due: queue.filter((m) => m.at <= now + 1000), later: queue.filter((m) => m.at > now + 1000) };
}

export function corsHeaders(origin: string | null, allowed: string): Record<string, string> {
  const base: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  const list = allowed.split(',').map((s) => s.trim());
  return origin && list.includes(origin) ? { ...base, 'Access-Control-Allow-Origin': origin } : base;
}

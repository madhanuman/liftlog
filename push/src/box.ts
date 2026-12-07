/**
 * Logik eines Durable Objects pro Abo: offene Nachrichten speichern, Wecker stellen, fällige senden.
 * Getrennt vom Worker, damit sie mit einem Speicher im Arbeitsspeicher testbar ist.
 */
import { dueSplit, type Message } from './rules';
import { createVapid, type Subscription, type Vapid } from './webpush';

/** Teil von DurableObjectStorage, den wir brauchen */
export interface Store {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<boolean>;
  deleteAll(): Promise<void>;
  setAlarm(at: number): Promise<void>;
  deleteAlarm(): Promise<void>;
}

/** sendet eine Nachricht, gibt den HTTP-Status des Push-Dienstes zurück */
export type Send = (sub: Subscription, m: Message) => Promise<number>;

export interface LastSend {
  at: number;
  status: number;
  title: string;
}

/**
 * Jede Planung und Absage zählt hoch; so merkt der Wecker, dass inzwischen etwas geändert wurde.
 * `v`: laufende Nummer des Geräts. Kommt eine ältere Anfrage nach einer neueren an, gilt sie nicht (false).
 */
async function bump(st: Store, v: number | undefined): Promise<boolean> {
  if (v != null) {
    if (v <= ((await st.get<number>('v')) ?? -Infinity)) return false;
    await st.put('v', v);
  }
  await st.put('gen', ((await st.get<number>('gen')) ?? 0) + 1);
  return true;
}

export async function schedule(st: Store, sub: Subscription, messages: Message[], now: number, v?: number): Promise<void> {
  if (!(await bump(st, v))) return;
  await st.put('sub', sub);
  await st.put('queue', messages);
  await st.setAlarm(Math.max(now, messages[0].at));
}

export async function cancel(st: Store, v?: number): Promise<void> {
  if (!(await bump(st, v))) return;
  await st.delete('queue');
  await st.deleteAlarm();
}

export async function readStatus(st: Store): Promise<LastSend | null> {
  return (await st.get<LastSend>('last')) ?? null;
}

export async function runAlarm(st: Store, send: Send, now: () => number): Promise<void> {
  const sub = await st.get<Subscription>('sub');
  const queue = (await st.get<Message[]>('queue')) ?? [];
  const gen = await st.get<number>('gen');
  if (!sub || queue.length === 0) return;
  const { due, later } = dueSplit(queue, now());
  for (const m of due) {
    const status = await send(sub, m).catch(() => 0);
    await st.put('last', { at: now(), status, title: m.title } satisfies LastSend);
    if (status === 404 || status === 410) {
      // Abo gibt es nicht mehr
      await st.deleteAll();
      return;
    }
  }
  if ((await st.get<number>('gen')) !== gen) return;
  if (later.length > 0) {
    await st.put('queue', later);
    await st.setAlarm(later[0].at);
  } else {
    await st.delete('queue');
  }
}

/** VAPID-Schlüssel: beim ersten Aufruf erzeugt, danach immer derselbe (der private bleibt im Speicher) */
export async function vapidKeys(st: Store): Promise<Vapid> {
  const have = await st.get<Vapid>('vapid');
  if (have) return have;
  const v = await createVapid();
  await st.put('vapid', v);
  return v;
}

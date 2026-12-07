import { describe, expect, it } from 'vitest';
import { cancel, readStatus, runAlarm, schedule, vapidKeys, type Store } from './box';
import type { Message } from './rules';
import type { Subscription } from './webpush';

/** Speicher wie im Durable Object, im Arbeitsspeicher */
function memStore() {
  const data = new Map<string, unknown>();
  let alarm: number | null = null;
  const st: Store = {
    get: async <T>(k: string) => structuredClone(data.get(k)) as T | undefined,
    put: async (k, v) => void data.set(k, structuredClone(v)),
    delete: async (k) => data.delete(k),
    deleteAll: async () => {
      data.clear();
      alarm = null;
    },
    setAlarm: async (at) => void (alarm = at),
    deleteAlarm: async () => void (alarm = null),
  };
  return { st, data, alarm: () => alarm };
}

const SUB: Subscription = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'p', auth: 'a' } };
const T0 = 1_000_000;
const msgs: Message[] = [
  { at: T0 + 3_000, title: 'Pause vorbei', body: 'Latzug', tag: 'pause-1' },
  { at: T0 + 63_000, title: 'Pause 1 Min überzogen', body: 'Latzug', tag: 'pause-2' },
];

describe('Planung im Durable Object', () => {
  it('Planen setzt den Wecker auf die erste Nachricht', async () => {
    const m = memStore();
    await schedule(m.st, SUB, msgs, T0);
    expect(m.alarm()).toBe(T0 + 3_000);
    expect(m.data.get('queue')).toEqual(msgs);
  });

  it('Wecker schickt fällige Nachrichten und stellt sich auf die nächste', async () => {
    const m = memStore();
    await schedule(m.st, SUB, msgs, T0);
    const sent: string[] = [];
    await runAlarm(m.st, async (_s, msg) => (sent.push(msg.title), 201), () => T0 + 3_000);
    expect(sent).toEqual(['Pause vorbei']);
    expect(m.alarm()).toBe(T0 + 63_000);
    await runAlarm(m.st, async (_s, msg) => (sent.push(msg.title), 201), () => T0 + 63_000);
    expect(sent).toEqual(['Pause vorbei', 'Pause 1 Min überzogen']);
    expect(m.data.get('queue')).toBeUndefined();
    expect(await readStatus(m.st)).toMatchObject({ status: 201, title: 'Pause 1 Min überzogen' });
  });

  it('Absagen löscht offene Nachrichten und den Wecker', async () => {
    const m = memStore();
    await schedule(m.st, SUB, msgs, T0);
    await cancel(m.st);
    expect(m.alarm()).toBeNull();
    const sent: string[] = [];
    await runAlarm(m.st, async (_s, msg) => (sent.push(msg.title), 201), () => T0 + 3_000);
    expect(sent).toEqual([]);
  });

  it('Absage während des Sendens holt die Erinnerung nicht zurück', async () => {
    const m = memStore();
    await schedule(m.st, SUB, msgs, T0);
    await runAlarm(m.st, async () => (await cancel(m.st), 201), () => T0 + 3_000);
    expect(m.alarm()).toBeNull();
    expect(m.data.get('queue')).toBeUndefined();
  });

  it('neue Planung während des Sendens bleibt bestehen', async () => {
    const m = memStore();
    await schedule(m.st, SUB, msgs, T0);
    const neu: Message[] = [{ at: T0 + 200_000, title: 'Pause vorbei', body: 'Rudern' }];
    await runAlarm(m.st, async () => (await schedule(m.st, SUB, neu, T0 + 3_000), 201), () => T0 + 3_000);
    expect(m.data.get('queue')).toEqual(neu);
    expect(m.alarm()).toBe(T0 + 200_000);
  });

  it('ältere Anfragen, die später ankommen, werden ignoriert', async () => {
    const m = memStore();
    const neu: Message[] = [{ at: T0 + 200_000, title: 'Pause vorbei', body: 'Rudern' }];
    await schedule(m.st, SUB, neu, T0, 5);
    await schedule(m.st, SUB, msgs, T0, 4);
    await cancel(m.st, 3);
    expect(m.data.get('queue')).toEqual(neu);
    expect(m.alarm()).toBe(T0 + 200_000);
    await cancel(m.st, 6);
    await schedule(m.st, SUB, msgs, T0, 6);
    expect(m.alarm()).toBeNull();
    await schedule(m.st, SUB, msgs, T0, 7);
    expect(m.alarm()).toBe(T0 + 3_000);
  });

  it('abgelaufenes Abo (410) wird ganz gelöscht', async () => {
    const m = memStore();
    await schedule(m.st, SUB, msgs, T0);
    await runAlarm(m.st, async () => 410, () => T0 + 3_000);
    expect(m.data.size).toBe(0);
    expect(m.alarm()).toBeNull();
  });

  it('Fehler beim Senden bricht nicht ab und wird als Status 0 gemerkt', async () => {
    const m = memStore();
    await schedule(m.st, SUB, msgs, T0);
    await runAlarm(
      m.st,
      async () => {
        throw new Error('Netz');
      },
      () => T0 + 3_000,
    );
    expect(await readStatus(m.st)).toMatchObject({ status: 0 });
    expect(m.alarm()).toBe(T0 + 63_000);
  });
});

describe('VAPID-Schlüssel', () => {
  it('werden einmal erzeugt und danach wiederverwendet', async () => {
    const m = memStore();
    const a = await vapidKeys(m.st);
    const b = await vapidKeys(m.st);
    expect(a.publicKey).toBe(b.publicKey);
    expect(a.publicKey.length).toBe(87);
  });
});

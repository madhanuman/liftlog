import { describe, expect, it } from 'vitest';
import { corsHeaders, dueSplit, MAX_AHEAD_MS, parseMessages, parseSubscription } from './rules';

const P256DH = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
const AUTH = 'BTBZMqHH6r4Tts7J_aSIgg';
const sub = (endpoint: string, keys: unknown = { p256dh: P256DH, auth: AUTH }) => ({ endpoint, keys, expirationTime: null });

describe('Abo prüfen', () => {
  it('nimmt Abos der bekannten Push-Dienste an und gibt nur Endpunkt und Schlüssel zurück', () => {
    for (const ep of [
      'https://web.push.apple.com/QGuQyavXutnMH3bY',
      'https://fcm.googleapis.com/fcm/send/abc:def',
      'https://updates.push.services.mozilla.com/wpush/v2/gAAAA',
      'https://wns2-par02p.notify.windows.com/w/?token=x',
    ]) {
      expect(parseSubscription(sub(ep))).toEqual({ endpoint: ep, keys: { p256dh: P256DH, auth: AUTH } });
    }
  });

  it('lehnt andere Hosts, http und kaputte Schlüssel ab', () => {
    expect(() => parseSubscription(sub('https://evil.example/push'))).toThrow();
    expect(() => parseSubscription(sub('https://web.push.apple.com.evil.example/x'))).toThrow();
    expect(() => parseSubscription(sub('http://web.push.apple.com/x'))).toThrow();
    expect(() => parseSubscription(sub('https://web.push.apple.com/x', { p256dh: AUTH, auth: AUTH }))).toThrow();
    expect(() => parseSubscription(sub('https://web.push.apple.com/x', { p256dh: P256DH, auth: P256DH }))).toThrow();
    expect(() => parseSubscription(sub('https://web.push.apple.com/x', { p256dh: P256DH }))).toThrow();
    expect(() => parseSubscription(null)).toThrow();
    expect(() => parseSubscription(sub('https://web.push.apple.com/' + 'x'.repeat(2000)))).toThrow();
  });
});

describe('Nachrichten prüfen', () => {
  const now = 1_000_000_000_000;

  it('rechnet «in ms» mit der Server-Uhr um, sortiert und behält nur Zeit, Titel, Text und Tag', () => {
    const out = parseMessages(
      [
        { in: 63_000, title: 'Pause 1 Min überzogen', body: 'Latzug wartet', tag: 'pause-2', extra: 1 },
        { in: 3_000, title: 'Pause vorbei', body: 'Weiter mit Latzug', tag: 'pause-1' },
      ],
      now,
    );
    expect(out).toEqual([
      { at: now + 3_000, title: 'Pause vorbei', body: 'Weiter mit Latzug', tag: 'pause-1' },
      { at: now + 63_000, title: 'Pause 1 Min überzogen', body: 'Latzug wartet', tag: 'pause-2' },
    ]);
  });

  it('lehnt leere Listen, zu viele, zu ferne oder zu alte Zeiten und falsche Typen ab', () => {
    const ok = { in: 1000, title: 'T', body: 'B' };
    expect(() => parseMessages([], now)).toThrow();
    expect(() => parseMessages([ok, ok, ok, ok], now)).toThrow();
    expect(() => parseMessages([{ ...ok, in: MAX_AHEAD_MS + 1 }], now)).toThrow();
    expect(() => parseMessages([{ ...ok, in: -61_000 }], now)).toThrow();
    expect(() => parseMessages([{ ...ok, in: 'bald' }], now)).toThrow();
    expect(() => parseMessages([{ title: 'T', body: 'B', at: now + 1000 }], now)).toThrow();
    expect(() => parseMessages([{ ...ok, title: '' }], now)).toThrow();
    expect(() => parseMessages([{ ...ok, title: 7 }], now)).toThrow();
    expect(() => parseMessages('x', now)).toThrow();
  });

  it('kürzt zu lange Texte', () => {
    const [m] = parseMessages([{ in: 0, title: 'T'.repeat(200), body: 'B'.repeat(500), tag: 'x'.repeat(100) }], now);
    expect(m.title.length).toBe(60);
    expect(m.body.length).toBe(160);
    expect(m.tag?.length).toBe(32);
  });
});

describe('fällige Nachrichten', () => {
  it('fällig ist, was bis 1 s nach jetzt geplant ist', () => {
    const q = [
      { at: 1000, title: 'a', body: '' },
      { at: 2900, title: 'b', body: '' },
      { at: 5000, title: 'c', body: '' },
    ];
    const r = dueSplit(q, 2000);
    expect(r.due.map((m) => m.title)).toEqual(['a', 'b']);
    expect(r.later.map((m) => m.title)).toEqual(['c']);
  });
});

describe('CORS', () => {
  const allowed = 'https://madhanuman.github.io, http://localhost:5173';
  it('erlaubt nur die eigenen Ursprünge', () => {
    expect(corsHeaders('https://madhanuman.github.io', allowed)['Access-Control-Allow-Origin']).toBe('https://madhanuman.github.io');
    expect(corsHeaders('http://localhost:5173', allowed)['Access-Control-Allow-Origin']).toBe('http://localhost:5173');
    expect(corsHeaders('https://evil.example', allowed)['Access-Control-Allow-Origin']).toBeUndefined();
    expect(corsHeaders(null, allowed)['Access-Control-Allow-Origin']).toBeUndefined();
  });
});

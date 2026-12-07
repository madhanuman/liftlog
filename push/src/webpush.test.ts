import { describe, expect, it } from 'vitest';
import { b64url, buildPush, createVapid, encrypt, fromB64url, vapidAuth } from './webpush';

const join = (s: string) => s.replace(/\s+/g, '');

// RFC 8291, Abschnitt 5 und Anhang A
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  asPublic: join('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIg Dll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'),
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  uaPublic: join('BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcx aOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4'),
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  body: join(`DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml
    mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT
    pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN`),
};

async function rfcServerKeys(): Promise<CryptoKeyPair> {
  const pub = fromB64url(RFC.asPublic);
  const jwk = { kty: 'EC', crv: 'P-256', x: b64url(pub.slice(1, 33)), y: b64url(pub.slice(33, 65)), d: RFC.asPrivate };
  const privateKey = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const publicKey = await crypto.subtle.importKey('raw', pub, { name: 'ECDH', namedCurve: 'P-256' }, true, []);
  return { privateKey, publicKey };
}

const text = (s: string) => new TextEncoder().encode(s);
const parts = (jwt: string) => jwt.split('.');
const decodeJson = (s: string) => JSON.parse(new TextDecoder().decode(fromB64url(s)));

describe('base64url', () => {
  it('ohne Auffüllzeichen und URL-sicher, hin und zurück', () => {
    const bytes = Uint8Array.from([251, 255, 0, 1, 62, 63]);
    expect(b64url(bytes)).toBe('-_8AAT4_');
    expect([...fromB64url('-_8AAT4_')]).toEqual([...bytes]);
  });
});

describe('Verschlüsselung (RFC 8291, aes128gcm)', () => {
  it('ergibt genau die Nachricht aus dem RFC-Beispiel', async () => {
    const out = await encrypt(RFC.uaPublic, RFC.auth, text(RFC.plaintext), { salt: fromB64url(RFC.salt), serverKeys: await rfcServerKeys() });
    expect(b64url(out)).toBe(RFC.body);
  });

  it('nimmt ohne Vorgabe jedes Mal neues Salz und einen neuen Schlüssel', async () => {
    const a = await encrypt(RFC.uaPublic, RFC.auth, text('Pause vorbei'));
    const b = await encrypt(RFC.uaPublic, RFC.auth, text('Pause vorbei'));
    // Kopf 86 Byte (Salz 16, Satzgrösse 4, Länge 1, Schlüssel 65) + Text + Trennbyte + Tag 16
    expect(a.length).toBe(86 + 12 + 1 + 16);
    expect(new DataView(a.buffer).getUint32(16)).toBe(4096);
    expect(a[20]).toBe(65);
    expect(a[21]).toBe(4);
    expect(b64url(a.slice(0, 16))).not.toBe(b64url(b.slice(0, 16)));
    expect(b64url(a.slice(21, 86))).not.toBe(b64url(b.slice(21, 86)));
  });
});

describe('VAPID (RFC 8292)', () => {
  it('erzeugt ein P-256-Schlüsselpaar, öffentlicher Schlüssel unkomprimiert', async () => {
    const v = await createVapid();
    const pub = fromB64url(v.publicKey);
    expect(pub.length).toBe(65);
    expect(pub[0]).toBe(4);
    expect(v.privateJwk.d).toBeTruthy();
  });

  it('signiert ein JWT für den Push-Dienst, gültig 1 Stunde', async () => {
    const v = await createVapid();
    const now = Date.UTC(2026, 11, 7, 12, 0, 0);
    const auth = await vapidAuth('https://web.push.apple.com/QGuQyavXutnMH/abc', v, 'https://madhanuman.github.io/liftlog/', now);
    const m = /^vapid t=([\w-]+\.[\w-]+\.[\w-]+), k=([\w-]+)$/.exec(auth);
    expect(m).not.toBeNull();
    const [jwt, k] = [m![1], m![2]];
    expect(k).toBe(v.publicKey);
    const [h, c, sig] = parts(jwt);
    expect(decodeJson(h)).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(decodeJson(c)).toEqual({ aud: 'https://web.push.apple.com', exp: now / 1000 + 3600, sub: 'https://madhanuman.github.io/liftlog/' });
    const key = await crypto.subtle.importKey('raw', fromB64url(v.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, fromB64url(sig), text(`${h}.${c}`));
    expect(ok).toBe(true);
  });
});

describe('Push-Anfrage', () => {
  it('POST an den Endpunkt mit verschlüsseltem Inhalt, TTL und hoher Dringlichkeit', async () => {
    const v = await createVapid();
    const sub = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: RFC.uaPublic, auth: RFC.auth } };
    const { url, init } = await buildPush(sub, { title: 'Pause vorbei', body: 'Latzug' }, v, 'https://madhanuman.github.io/liftlog/', 90);
    expect(url).toBe(sub.endpoint);
    expect(init.method).toBe('POST');
    const h = init.headers as Record<string, string>;
    expect(h['Content-Encoding']).toBe('aes128gcm');
    expect(h['Content-Type']).toBe('application/octet-stream');
    expect(h.TTL).toBe('90');
    expect(h.Urgency).toBe('high');
    expect(h.Authorization).toMatch(/^vapid t=.+, k=/);
    expect((init.body as Uint8Array).length).toBeGreaterThan(86 + 16);
  });
});

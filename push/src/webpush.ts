/**
 * Web Push ohne Abhängigkeiten, nur WebCrypto (läuft im Worker und in Node):
 * Verschlüsselung nach RFC 8291 (aes128gcm) und Absender-Ausweis VAPID nach RFC 8292.
 */

type Bytes = Uint8Array<ArrayBuffer>;

const enc = new TextEncoder();

export function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64url(s: string): Bytes {
  const std = s.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(std.padEnd(Math.ceil(std.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
}

function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, bytes: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
}

export interface EncryptOptions {
  /** nur für Tests: festes Salz und fester Absender-Schlüssel */
  salt?: Bytes;
  serverKeys?: CryptoKeyPair;
}

/** Verschlüsselt eine Nachricht für ein Abo (Schlüssel p256dh und auth des Geräts). */
export async function encrypt(p256dh: string, auth: string, plaintext: Uint8Array, opts: EncryptOptions = {}): Promise<Bytes> {
  const uaPublic = fromB64url(p256dh);
  const salt = opts.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const server = opts.serverKeys ?? ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', server.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, server.privateKey, 256));
  const ikm = await hkdf(fromB64url(auth), ecdh, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // ein einziger Datensatz: Text + Trennbyte 0x02
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(plaintext, Uint8Array.of(2))));
  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  return concat(header, asPublic, cipher);
}

export interface Vapid {
  /** unkomprimierter öffentlicher Schlüssel, base64url (applicationServerKey) */
  publicKey: string;
  privateJwk: JsonWebKey;
}

export async function createVapid(): Promise<Vapid> {
  const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const publicKey = b64url(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)));
  const privateJwk = (await crypto.subtle.exportKey('jwk', kp.privateKey)) as JsonWebKey;
  return { publicKey, privateJwk };
}

/** Authorization-Kopf: JWT (ES256) für den Push-Dienst des Endpunkts, 1 Stunde gültig. */
export async function vapidAuth(endpoint: string, vapid: Vapid, subject: string, now = Date.now()): Promise<string> {
  const head = b64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 3600, sub: subject })));
  const key = await crypto.subtle.importKey('jwk', vapid.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${claims}`)));
  return `vapid t=${head}.${claims}.${b64url(sig)}, k=${vapid.publicKey}`;
}

export interface Subscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export async function buildPush(sub: Subscription, payload: unknown, vapid: Vapid, subject: string, ttlSec: number): Promise<{ url: string; init: RequestInit }> {
  const body = await encrypt(sub.keys.p256dh, sub.keys.auth, enc.encode(JSON.stringify(payload)));
  return {
    url: sub.endpoint,
    init: {
      method: 'POST',
      headers: {
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(ttlSec),
        Urgency: 'high',
        Authorization: await vapidAuth(sub.endpoint, vapid, subject),
      },
      body,
    },
  };
}

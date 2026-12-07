/**
 * LiftLog Push-Server (Cloudflare Worker): schickt die Mitteilung «Pause vorbei» zur geplanten Zeit.
 * GET /key → öffentlicher VAPID-Schlüssel; POST /schedule, /cancel, /status mit dem Abo des Geräts.
 * Pro Abo ein Durable Object mit Wecker. Text/plain-Body, damit der Browser keine Vorab-Anfrage braucht.
 */
import { cancel, readStatus, runAlarm, schedule, vapidKeys, type Store } from './box';
import { corsHeaders, parseMessages, parseSubscription, type Message } from './rules';
import { b64url, buildPush, type Subscription, type Vapid } from './webpush';

interface Env {
  PUSH: DurableObjectNamespace;
  ALLOWED_ORIGINS: string;
  SUBJECT: string;
}

/** «Pause vorbei» nach 90 s nicht mehr zustellen */
const TTL_SEC = 90;

type Op = { op: 'vapid' } | { op: 'schedule'; sub: Subscription; messages: Message[]; v?: number } | { op: 'cancel'; v?: number } | { op: 'status' };

const json = (data: unknown, status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });

async function hash(s: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
}

function call(env: Env, name: string, op: Op): Promise<Response> {
  return env.PUSH.get(env.PUSH.idFromName(name)).fetch('https://box/', { method: 'POST', body: JSON.stringify(op) });
}

async function getVapid(env: Env): Promise<Vapid> {
  return (await (await call(env, 'vapid', { op: 'vapid' })).json()) as Vapid;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const cors = corsHeaders(req.headers.get('Origin'), env.ALLOWED_ORIGINS);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const path = new URL(req.url).pathname;
    try {
      if (req.method === 'GET' && path === '/key') return json({ key: (await getVapid(env)).publicKey }, 200, cors);
      if (req.method === 'POST' && (path === '/schedule' || path === '/cancel' || path === '/status')) {
        const data = JSON.parse(await req.text()) as { subscription?: unknown; messages?: unknown; v?: unknown };
        const sub = parseSubscription(data.subscription);
        const v = typeof data.v === 'number' && Number.isFinite(data.v) ? data.v : undefined;
        const op: Op =
          path === '/schedule' ? { op: 'schedule', sub, messages: parseMessages(data.messages, Date.now()), v } : path === '/cancel' ? { op: 'cancel', v } : { op: 'status' };
        const res = await call(env, 'abo:' + (await hash(sub.endpoint)), op);
        return json(await res.json(), res.status, cors);
      }
      return json({ error: 'Nicht gefunden' }, 404, cors);
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'Fehler' }, 400, cors);
    }
  },
};

export class PushBox {
  private readonly st: Store;
  private readonly env: Env;

  constructor(state: DurableObjectState, env: Env) {
    this.st = state.storage;
    this.env = env;
  }

  async fetch(req: Request): Promise<Response> {
    const op = (await req.json()) as Op;
    switch (op.op) {
      case 'vapid':
        return json(await vapidKeys(this.st), 200);
      case 'schedule':
        await schedule(this.st, op.sub, op.messages, Date.now(), op.v);
        return json({ ok: true }, 200);
      case 'cancel':
        await cancel(this.st, op.v);
        return json({ ok: true }, 200);
      case 'status':
        return json({ last: await readStatus(this.st) }, 200);
    }
  }

  async alarm(): Promise<void> {
    const vapid = await getVapid(this.env);
    await runAlarm(
      this.st,
      async (sub, m) => {
        const { url, init } = await buildPush(sub, { title: m.title, body: m.body, tag: m.tag }, vapid, this.env.SUBJECT, TTL_SEC);
        const res = await fetch(url, init);
        if (!res.ok) console.log('Push', res.status, (await res.text()).slice(0, 300));
        return res.status;
      },
      Date.now,
    );
  }
}

// Für den Deploy im CI: Konto-ID ermitteln und sicherstellen, dass das Konto eine workers.dev-Subdomain hat.
// Schreibt CLOUDFLARE_ACCOUNT_ID und PUSH_URL nach $GITHUB_ENV.
import { appendFileSync } from 'node:fs';

const token = process.env.CLOUDFLARE_API_TOKEN;
const api = async (path, init = {}) => {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  return res.json();
};
const fail = (msg, r) => {
  console.log(`::error::${msg}: ${JSON.stringify(r?.errors ?? r)}`);
  process.exit(1);
};

const accounts = await api('/accounts');
if (!accounts.success || !accounts.result?.length) fail('Kein Cloudflare-Konto für den Token', accounts);
const id = accounts.result[0].id;
console.log(`::add-mask::${id}`);

let sub = await api(`/accounts/${id}/workers/subdomain`);
if (!sub.success || !sub.result?.subdomain) {
  const name = `liftlog-${crypto.randomUUID().slice(0, 6)}`;
  sub = await api(`/accounts/${id}/workers/subdomain`, { method: 'PUT', body: JSON.stringify({ subdomain: name }) });
  if (!sub.success) fail('workers.dev-Subdomain anlegen fehlgeschlagen', sub);
  console.log(`workers.dev-Subdomain angelegt: ${name}`);
}
const url = `https://liftlog-push.${sub.result.subdomain}.workers.dev`;
console.log(`Push-Server: ${url}`);
appendFileSync(process.env.GITHUB_ENV, `CLOUDFLARE_ACCOUNT_ID=${id}\nPUSH_URL=${url}\n`);

import type { BackupStatus } from '../data/backup';
import type { IconName } from '../components/Icon';
import { C } from '../theme';

/** Ab so vielen Tagen vor Ablauf des Tokens warnt Home. */
export const TOKEN_WARN_DAYS = 21;

/** Ganze Tage bis zum Ablauf (Header von GitHub, z.B. «2027-12-03 17:45:44 +0100» oder «… UTC»), negativ = abgelaufen. */
export function tokenDaysLeft(expires: string | null, now: Date): number | null {
  const m = expires?.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)\s*(UTC|Z|[+-]\d{2}:?\d{2})?/);
  if (!m) return null;
  const tz = !m[3] || m[3] === 'UTC' || m[3] === 'Z' ? 'Z' : `${m[3].slice(0, 3)}:${m[3].slice(-2)}`;
  const t = Date.parse(`${m[1]}T${m[2]}${tz}`);
  return Number.isFinite(t) ? Math.floor((t - now.getTime()) / 86_400_000) : null;
}

export function backupLabel(b: BackupStatus, now: Date = new Date()): { text: string; color: string; icon: IconName } {
  if (b.state === 'error') return { text: 'Backup-Fehler', color: C.down, icon: 'alert' };
  if (b.state === 'off') return { text: 'Kein Backup', color: C.down, icon: 'alert' };
  const days = tokenDaysLeft(b.tokenExpires, now);
  if (days != null && days <= TOKEN_WARN_DAYS) {
    const text = days < 0 ? 'Token abgelaufen' : days === 0 ? 'Token läuft heute ab' : `Token: noch ${days} ${days === 1 ? 'Tag' : 'Tage'}`;
    return { text, color: C.down, icon: 'key' };
  }
  switch (b.state) {
    case 'saving':
      return { text: 'Sichere …', color: C.text2, icon: 'cloud' };
    case 'pending':
      return { text: b.pending === 1 ? 'Nicht gesichert (1 Änderung)' : `Nicht gesichert (${b.pending} Änderungen)`, color: C.text2, icon: 'cloud' };
    default:
      return { text: 'Gesichert', color: C.ok, icon: 'cloudCheck' };
  }
}

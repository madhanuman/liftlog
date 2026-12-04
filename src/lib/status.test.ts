import { describe, expect, it } from 'vitest';
import { backupLabel, tokenDaysLeft } from './status';
import type { BackupStatus } from '../data/backup';

const ok = (tokenExpires: string | null): BackupStatus => ({ state: 'ok', pending: 0, lastAt: 1, error: null, tokenExpires });

describe('tokenDaysLeft', () => {
  it('liest das Format von GitHub (UTC oder Zeitzone)', () => {
    expect(tokenDaysLeft('2027-12-03 17:45:44 +0100', new Date('2027-11-20T12:00:00Z'))).toBe(13);
    expect(tokenDaysLeft('2027-12-03 10:00:00 UTC', new Date('2027-12-02T12:00:00Z'))).toBe(0);
    expect(tokenDaysLeft('2027-12-03 10:00:00 UTC', new Date('2027-12-03T12:00:00Z'))).toBeLessThan(0);
  });
  it('ohne oder mit unbekanntem Datum: null', () => {
    expect(tokenDaysLeft(null, new Date())).toBeNull();
    expect(tokenDaysLeft('bald', new Date())).toBeNull();
  });
});

describe('backupLabel mit Token-Ablauf', () => {
  const now = new Date('2027-11-20T12:00:00Z');
  it('ab 21 Tagen vor Ablauf warnen statt «Gesichert»', () => {
    expect(backupLabel(ok('2027-12-03 17:45:44 +0100'), now)).toMatchObject({ text: 'Token: noch 13 Tage', icon: 'key' });
    expect(backupLabel(ok('2027-11-21 18:00:00 UTC'), now).text).toBe('Token: noch 1 Tag');
    expect(backupLabel(ok('2027-11-20 18:00:00 UTC'), now).text).toBe('Token läuft heute ab');
    expect(backupLabel(ok('2027-11-19 18:00:00 UTC'), now).text).toBe('Token abgelaufen');
  });
  it('weit vor Ablauf oder ohne Datum: normaler Status', () => {
    expect(backupLabel(ok('2028-01-30 18:00:00 UTC'), now).text).toBe('Gesichert');
    expect(backupLabel(ok(null), now).text).toBe('Gesichert');
  });
  it('ein Backup-Fehler bleibt wichtiger', () => {
    expect(backupLabel({ ...ok('2027-11-25 18:00:00 UTC'), state: 'error', error: 'Token ungültig oder abgelaufen' }, now).text).toBe('Backup-Fehler');
  });
});

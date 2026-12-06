import { describe, expect, it } from 'vitest';
import { buildBackup, mergeBackups, parseBackup, toCsv } from './backupFormat';
import { seedPlanData, seedSessions } from '../data/seed';
import { DEFAULT_SETTINGS, type BackupFile, type Session } from '../types';
import { base64ToUtf8, utf8ToBase64 } from '../data/github';

describe('Backup-Format', () => {
  const plan = seedPlanData();
  const sessions = seedSessions(plan);

  it('Roundtrip JSON', () => {
    const b = buildBackup(plan, DEFAULT_SETTINGS, sessions, '2026-12-03T10:00:00.000Z');
    const back = parseBackup(JSON.stringify(b));
    expect(back.plan.workouts).toHaveLength(3);
    expect(back.sessions).toHaveLength(1);
    expect(back.updatedAt).toBe('2026-12-03T10:00:00.000Z');
    expect(JSON.stringify(back)).not.toMatch(/token/i);
  });

  it('lehnt fremde Dateien ab', () => {
    expect(() => parseBackup('nope')).toThrow('kein gültiges JSON');
    expect(() => parseBackup('{"a":1}')).toThrow('Keine LiftLog-Datei');
  });

  it('CSV mit Kopfzeile und einer Zeile pro Satz', () => {
    const csv = toCsv(plan, sessions).replace('﻿', '').trim().split('\r\n');
    expect(csv[0]).toBe('Datum;Einheit;Übung;Satz;kg;Wdh.;Gesamt kg');
    expect(csv).toHaveLength(1 + 7);
    expect(csv[4]).toBe('2026-12-02;Torso A;Latzug (neutraler Griff);1;28.5;10;28.5');
  });

  it('CSV: kg wie eingetragen (Scheiben), Gesamt kg mit Grundgewicht der Maschine', () => {
    const csv = (p: typeof plan) => toCsv(p, sessions).replace('\uFEFF', '').trim().split('\r\n');
    expect(csv(plan)[1]).toBe('2026-12-02;Torso A;Flachbankdrücken (Maschine);1;60;8;68');
    const noBase = { ...plan, exercises: plan.exercises.map((e) => (e.id === 'iso-lateral-druecken' ? { ...e, baseKg: 0 } : e)) };
    expect(csv(noBase)[1]).toBe('2026-12-02;Torso A;Flachbankdrücken (Maschine);1;60;8;60');
  });

  it('Base64 mit Umlauten', () => {
    expect(base64ToUtf8(utf8ToBase64('Brustgestütztes Rudern'))).toBe('Brustgestütztes Rudern');
  });

  it('Seed: Kurznamen und Planwerte', () => {
    expect(plan.exercises.find((e) => e.id === 'latzug')?.short).toBe('Latzug');
    expect(sessions[0]).toMatchObject({ workoutName: 'Torso A', plannedCount: 6, partial: true });
    expect(sessions[0].entries[2]).toMatchObject({ exerciseId: 'schraege-brustpresse', plannedSets: 3, repMin: 8, repMax: 10 });
  });
});

describe('Zusammenführen (zwei Geräte)', () => {
  const plan = seedPlanData();
  const s = (id: string, updatedAt: string, reps = 10): Session => ({ id, date: '2026-12-01', workoutId: 'torso-a', updatedAt, entries: [{ exerciseId: 'latzug', sets: [{ kg: 28.5, reps }] }] });
  const file = (sessions: Session[], extra: Partial<BackupFile> = {}): BackupFile => ({ ...buildBackup(plan, DEFAULT_SETTINGS, sessions, '2026-12-01T10:00:00.000Z'), ...extra });

  it('vereinigt Einheiten beider Geräte', () => {
    const r = mergeBackups(file([s('a', 't1')]), file([s('b', 't1')]));
    expect(r.file.sessions.map((x) => x.id).sort()).toEqual(['a', 'b']);
    expect(r.localChanged).toBe(true);
    expect(r.remoteBehind).toBe(true);
  });
  it('gleiche Einheit: neuere Korrektur gewinnt', () => {
    const r = mergeBackups(file([s('a', '2026-12-01T10:00:00Z', 8)]), file([s('a', '2026-12-02T10:00:00Z', 9)]));
    expect(r.file.sessions[0].entries[0].sets[0].reps).toBe(9);
    expect(r.remoteBehind).toBe(false);
  });
  it('gelöschte Einheiten kommen nicht zurück', () => {
    const r = mergeBackups(file([], { deleted: { a: '2026-12-02T10:00:00Z' } }), file([s('a', 't1'), s('b', 't1')]));
    expect(r.file.sessions.map((x) => x.id)).toEqual(['b']);
    expect(r.file.deleted).toEqual({ a: '2026-12-02T10:00:00Z' });
    expect(r.remoteBehind).toBe(true);
  });
  it('neuerer Plan gewinnt, Einstellungen bleiben vom Gerät', () => {
    const newer = { ...plan, updatedAt: '2099-01-01T00:00:00Z', cycle: ['torso-a'] };
    const r = mergeBackups(file([]), { ...file([]), plan: newer, settings: { ...DEFAULT_SETTINGS, sound: false } });
    expect(r.file.plan.cycle).toEqual(['torso-a']);
    expect(r.file.settings.sound).toBe(true);
  });
  it('gleicher Stand: nichts zu tun', () => {
    const a = file([s('a', 't1')]);
    const b = parseBackup(JSON.stringify(a));
    const r = mergeBackups(a, b);
    expect(r.localChanged).toBe(false);
    expect(r.remoteBehind).toBe(false);
  });
  it('liest gelöschte Einheiten aus der Datei', () => {
    expect(parseBackup(JSON.stringify(file([], { deleted: { a: 'x', b: 3 as unknown as string } }))).deleted).toEqual({ a: 'x' });
  });
});

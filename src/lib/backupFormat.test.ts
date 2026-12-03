import { describe, expect, it } from 'vitest';
import { buildBackup, parseBackup, toCsv } from './backupFormat';
import { seedPlanData, seedSessions } from '../data/seed';
import { DEFAULT_SETTINGS } from '../types';
import { base64ToUtf8, utf8ToBase64 } from '../data/github';

describe('Backup-Format', () => {
  const plan = seedPlanData();
  const sessions = seedSessions(plan);

  it('Roundtrip JSON', () => {
    const b = buildBackup(plan, DEFAULT_SETTINGS, sessions, '2026-12-03T10:00:00.000Z');
    const back = parseBackup(JSON.stringify(b));
    expect(back.plan.workouts).toHaveLength(4);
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
    expect(csv[0]).toBe('Datum;Einheit;Übung;Satz;kg;Wdh.');
    expect(csv).toHaveLength(1 + 7);
    expect(csv[1]).toBe('2026-12-02;Torso A;Iso-Lateral horizontales Drücken (Hammer Strength);1;60;8');
    expect(csv[4]).toBe('2026-12-02;Torso A;Latzug (neutraler Griff);1;28.5;10');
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

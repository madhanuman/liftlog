import { describe, expect, it } from 'vitest';
import { estimateMinutes, uniqueId, workoutLook, workoutSummary } from './planUtil';
import { seedPlanData, seedSessions } from '../data/seed';
import rawSeed from '../../docs/seed/plan.json';
import type { Plan } from '../types';

describe('Plan-Helfer', () => {
  const plan = seedPlanData();
  // frühere Einheit Torso A aus dem Seed: Massstab aus dem Design und Einheit der ersten echten Daten
  const torsoA = (rawSeed as unknown as Plan).workouts[0];
  it('Torso A ohne Pause nach dem letzten Satz und mit vier Stationswechseln', () => {
    expect(estimateMinutes(torsoA, 120)).toBe(51);
  });
  it('in der leichten Woche (halbe Sätze) kürzer', () => {
    expect(estimateMinutes(torsoA, 120, true)).toBe(36);
  });
  it('Zusammenfassung für Torso A aus dem Seed', () => {
    expect(workoutSummary(plan, torsoA, seedSessions(plan))).toEqual({ up: 0, down: 1, hold: 2, fresh: 3, comeback: 0 });
  });
  it('nach 3 Wochen Pause zählt die Zusammenfassung den Wiedereinstieg', () => {
    // Seed: Torso A am 2.12. mit 3 Übungen geloggt
    expect(workoutSummary(plan, torsoA, seedSessions(plan), '2026-12-23').comeback).toBe(3);
    expect(workoutSummary(plan, torsoA, seedSessions(plan), '2026-12-10').comeback).toBe(0);
  });
  it('Bild einer Einheit; frühere Einheiten behalten im Verlauf ihr Bild', () => {
    expect(workoutLook(plan, 'ganzkoerper-b')).toEqual({ image: '02_limbs-a.webp', focus: null });
    expect(workoutLook(plan, 'limbs-b')).toEqual({ image: '04_limbs-b.webp', focus: null });
    expect(workoutLook(plan, 'constructor')).toEqual({ image: null, focus: null });
  });
  it('eindeutige IDs', () => {
    expect(uniqueId('Klimmzug assistiert', ['klimmzug-assistiert'])).toBe('klimmzug-assistiert-2');
    expect(uniqueId('Schräge Übung', [])).toBe('schraege-uebung');
  });
});

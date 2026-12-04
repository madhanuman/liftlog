import { describe, expect, it } from 'vitest';
import { estimateMinutes, uniqueId, workoutSummary } from './planUtil';
import { seedPlanData, seedSessions } from '../data/seed';

describe('Plan-Helfer', () => {
  const plan = seedPlanData();
  it('Torso A dauert ca. 55 Min (wie im Design)', () => {
    expect(estimateMinutes(plan.workouts[0], 120)).toBe(55);
  });
  it('in der leichten Woche (halbe Sätze) kürzer', () => {
    expect(estimateMinutes(plan.workouts[0], 120, true)).toBe(40);
  });
  it('Zusammenfassung für Torso A aus dem Seed', () => {
    expect(workoutSummary(plan, plan.workouts[0], seedSessions(plan))).toEqual({ up: 0, down: 1, hold: 2, fresh: 3, comeback: 0 });
  });
  it('nach 3 Wochen Pause zählt die Zusammenfassung den Wiedereinstieg', () => {
    // Seed: Torso A am 2.12. mit 3 Übungen geloggt
    expect(workoutSummary(plan, plan.workouts[0], seedSessions(plan), '2026-12-23').comeback).toBe(3);
    expect(workoutSummary(plan, plan.workouts[0], seedSessions(plan), '2026-12-10').comeback).toBe(0);
  });
  it('eindeutige IDs', () => {
    expect(uniqueId('Klimmzug assistiert', ['klimmzug-assistiert'])).toBe('klimmzug-assistiert-2');
    expect(uniqueId('Schräge Übung', [])).toBe('schraege-uebung');
  });
});

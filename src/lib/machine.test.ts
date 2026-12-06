import { describe, expect, it } from 'vitest';
import { entryBaseKg, stampBaseKg, withTotals } from './machine';
import type { Exercise, Plan, Session } from '../types';

const ex = (id: string, p: Partial<Exercise> = {}): Exercise => ({ id, name: id, muscle: 'Quadrizeps', image: null, stepKg: 2.5, bodyweight: false, ...p });
const plan = (exercises: Exercise[]): Plan => ({ version: 1, cycle: [], finishImage: null, exercises, workouts: [] });
const sess = (entries: Session['entries']): Session => ({ id: 's', date: '2026-12-06', workoutId: 'w', entries });

describe('Grundgewicht der Maschine', () => {
  const p = plan([ex('beinpresse', { baseKg: 27.5 }), ex('latzug'), ex('dips', { bodyweight: true, baseKg: 10 })]);

  it('gespeichertes Grundgewicht gilt, bei älteren Einträgen das aktuelle der Übung', () => {
    expect(entryBaseKg({ baseKg: 8 }, p.exercises[0])).toBe(8);
    expect(entryBaseKg({}, p.exercises[0])).toBe(27.5);
    expect(entryBaseKg({}, p.exercises[1])).toBe(0);
    expect(entryBaseKg({}, undefined)).toBe(0);
    expect(entryBaseKg({ baseKg: 10 }, p.exercises[2])).toBe(0); // Körpergewicht: kg ist nur das Zusatzgewicht
  });

  it('Statistik rechnet mit dem Gesamtgewicht (Scheiben + Grundgewicht)', () => {
    const s = sess([
      { exerciseId: 'beinpresse', sets: [{ kg: 40, reps: 10 }, { kg: 0, reps: 12 }] },
      { exerciseId: 'latzug', sets: [{ kg: 28.5, reps: 10 }] },
    ]);
    const [t] = withTotals([s], p);
    expect(t.entries[0].sets.map((x) => x.kg)).toEqual([67.5, 27.5]);
    expect(t.entries[1]).toBe(s.entries[1]);
    const plain = sess([{ exerciseId: 'latzug', sets: [{ kg: 28.5, reps: 10 }] }]);
    expect(withTotals([plain], p)[0]).toBe(plain);
  });

  it('nach einem Maschinenwechsel bleibt der Verlauf beim alten Grundgewicht', () => {
    const s = sess([{ exerciseId: 'beinpresse', baseKg: 27.5, sets: [{ kg: 40, reps: 10 }] }]);
    expect(withTotals([s], plan([ex('beinpresse', { baseKg: 0 })]))[0].entries[0].sets[0].kg).toBe(67.5);
  });

  it('beim Speichern wird das eingetragene Grundgewicht festgehalten', () => {
    const s = sess([
      { exerciseId: 'beinpresse', sets: [{ kg: 40, reps: 10 }] },
      { exerciseId: 'latzug', sets: [{ kg: 28.5, reps: 10 }] },
      { exerciseId: 'dips', sets: [{ kg: null, reps: 10 }] },
    ]);
    const set = plan([ex('beinpresse', { baseKg: 27.5 }), ex('latzug', { baseKg: 0 }), ex('dips', { bodyweight: true, baseKg: 10 })]);
    expect(stampBaseKg(s, set).entries.map((e) => e.baseKg)).toEqual([27.5, 0, undefined]);
    expect(stampBaseKg(s, plan([ex('beinpresse'), ex('latzug')])).entries.every((e) => e.baseKg === undefined)).toBe(true);
  });
});

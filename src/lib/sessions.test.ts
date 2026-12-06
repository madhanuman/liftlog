import { describe, expect, it } from 'vitest';
import { bestSet, countsForCycle, exercisesWithHistory, nextWorkoutId, setCount, strengthSeries, topSeries, volume, weeklySetsByMuscle } from './sessions';
import seedPlan from '../../docs/seed/plan.json';
import type { Plan, Session } from '../types';

const plan = seedPlan as unknown as Plan;
const sess = (id: string, date: string, workoutId: string, done: number, total = 6): Session => ({
  id, date, workoutId, plannedCount: total,
  entries: Array.from({ length: done }, (_, i) => ({ exerciseId: `e${i}`, sets: [{ kg: 10, reps: 8 }] })),
});

describe('Zyklus', () => {
  it('ohne Historie: Torso A', () => {
    expect(nextWorkoutId(plan, [])).toBe('torso-a');
  });
  it('abgebrochene Einheit zählt trotzdem (Seed: Torso A 3 von 6 → Limbs A)', () => {
    expect(countsForCycle(sess('a', '2026-12-02', 'torso-a', 3))).toBe(true);
    expect(nextWorkoutId(plan, [sess('a', '2026-12-02', 'torso-a', 1)])).toBe('limbs-a');
  });
  it('ohne eine erledigte Übung zählt die Einheit nicht', () => {
    expect(countsForCycle(sess('a', '2026-12-02', 'torso-a', 0))).toBe(false);
    expect(nextWorkoutId(plan, [sess('a', '2026-12-02', 'torso-a', 0)])).toBe('torso-a');
  });
  it('Torso A → Limbs A → Torso B → Limbs B → Torso A', () => {
    expect(nextWorkoutId(plan, [sess('a', '2026-12-01', 'torso-a', 6)])).toBe('limbs-a');
    expect(nextWorkoutId(plan, [sess('a', '2026-12-01', 'limbs-a', 9, 9)])).toBe('torso-b');
    expect(nextWorkoutId(plan, [sess('a', '2026-12-01', 'torso-b', 6)])).toBe('limbs-b');
    expect(nextWorkoutId(plan, [sess('a', '2026-12-01', 'limbs-b', 8, 8)])).toBe('torso-a');
  });
  it('Limbs B übersprungen → Torso A', () => {
    const list = [sess('tb', '2026-12-01', 'torso-b', 6)];
    expect(nextWorkoutId(plan, list, 'tb')).toBe('torso-a');
    expect(nextWorkoutId(plan, list, 'other')).toBe('limbs-b');
  });
  it('nimmt die neueste zählende Einheit', () => {
    const list = [sess('a', '2026-11-28', 'torso-a', 6), sess('b', '2026-11-30', 'limbs-a', 9, 9), sess('c', '2026-12-02', 'torso-b', 0)];
    expect(nextWorkoutId(plan, list)).toBe('torso-b');
  });
});

describe('Statistik', () => {
  const s: Session = {
    id: 'x', date: '2026-12-02', workoutId: 'torso-a',
    entries: [
      { exerciseId: 'latzug', sets: [{ kg: 28.5, reps: 10 }, { kg: 28.5, reps: 9 }] },
      { exerciseId: 'tibialis-raises', sets: [{ kg: null, reps: 20 }] },
    ],
  };
  it('Volumen = Σ kg × Wdh.', () => {
    expect(volume(s)).toBe(Math.round(28.5 * 19));
    expect(setCount(s)).toBe(3);
  });
  it('Topsatz-Serie und bester Satz', () => {
    const list: Session[] = [
      { id: 'a', date: '2026-11-01', workoutId: 'w', entries: [{ exerciseId: 'l', sets: [{ kg: 25, reps: 10 }, { kg: 27, reps: 6 }] }] },
      { id: 'b', date: '2026-11-08', workoutId: 'w', entries: [{ exerciseId: 'l', sets: [{ kg: 28.5, reps: 8 }, { kg: 28.5, reps: 10 }] }] },
    ];
    expect(topSeries(list, 'l')).toEqual([
      { sessionId: 'a', date: '2026-11-01', kg: 27, reps: 6 },
      { sessionId: 'b', date: '2026-11-08', kg: 28.5, reps: 10 },
    ]);
    expect(bestSet(list, 'l')).toEqual({ kg: 28.5, reps: 10 });
    expect(exercisesWithHistory(list)).toEqual(['l']);
  });
});

describe('Kraftverlauf', () => {
  it('ohne Einheiten der leichten Woche (sonst sähe es nach einem Einbruch aus)', () => {
    const at = (id: string, date: string, reps: number, deload = false): Session => ({
      id, date, workoutId: 'w', entries: [{ exerciseId: 'bank', sets: [{ kg: 60, reps }] }], ...(deload ? { deload } : {}),
    });
    const list = [at('a', '2026-11-02', 8), at('d', '2026-11-05', 6, true), at('b', '2026-11-09', 8)];
    expect(strengthSeries(list, 'bank').map((p) => p.sessionId)).toEqual(['a', 'b']);
  });
});

describe('Sätze pro Muskel und Woche', () => {
  const mini: Plan = {
    version: 1,
    cycle: ['w'],
    finishImage: null,
    exercises: [
      { id: 'bank', name: 'Bank', muscle: 'Brust', image: null, stepKg: 2.5, bodyweight: false },
      { id: 'latzug', name: 'Latzug', muscle: 'Rücken', image: null, stepKg: 2.5, bodyweight: false },
      { id: 'curl', name: 'Curl', muscle: 'Bizeps', image: null, stepKg: 1, bodyweight: false },
      { id: 'wade', name: 'Wade', muscle: 'Waden', image: null, stepKg: 5, bodyweight: false },
    ],
    workouts: [{ id: 'w', name: 'W', kind: '', image: null, optionalInCycle: false, items: ['bank', 'latzug', 'curl', 'wade'].map((exerciseId) => ({ exerciseId, sets: 3, repMin: 8, repMax: 10, startKg: null, restSec: null, supersetWithNext: false, optional: false })) }],
  };
  const at = (date: string, done: Record<string, number>): Session => ({
    id: date, date, workoutId: 'w', entries: Object.entries(done).map(([exerciseId, n]) => ({ exerciseId, sets: Array.from({ length: n }, () => ({ kg: 10, reps: 8 })) })),
  });

  it('direkte Sätze der letzten 4 Wochen, Ø pro Woche, grösste zuerst, Plan-Muskeln auch mit 0', () => {
    const list = [at('2026-11-06', { bank: 3 }), at('2026-11-07', { bank: 3, latzug: 3 }), at('2026-11-20', { bank: 4, curl: 2 }), at('2026-12-04', { latzug: 3 })];
    expect(weeklySetsByMuscle(mini, list, '2026-12-04')).toEqual([
      { muscle: 'Brust', perWeek: 1.75 },
      { muscle: 'Rücken', perWeek: 1.5 },
      { muscle: 'Bizeps', perWeek: 0.5 },
      { muscle: 'Waden', perWeek: 0 },
    ]);
  });
  it('kürzerer Verlauf: durch die Wochen seit der ersten Einheit (mindestens 1)', () => {
    expect(weeklySetsByMuscle(mini, [at('2026-11-21', { bank: 4 }), at('2026-12-01', { bank: 2 })], '2026-12-04')[0]).toEqual({ muscle: 'Brust', perWeek: 3 });
    expect(weeklySetsByMuscle(mini, [at('2026-12-03', { bank: 5 })], '2026-12-04')[0]).toEqual({ muscle: 'Brust', perWeek: 5 });
  });
  it('ohne Einheiten keine Werte', () => {
    expect(weeklySetsByMuscle(mini, [], '2026-12-04')).toEqual([]);
  });
});

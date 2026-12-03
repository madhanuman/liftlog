import { describe, expect, it } from 'vitest';
import { evaluate, lastPerformance, recommend, summarize, workingKg } from './progression';
import type { PlanItem, Session } from '../types';

const item = (p: Partial<PlanItem> = {}): PlanItem => ({
  exerciseId: 'latzug', sets: 3, repMin: 8, repMax: 10, startKg: 28.5, restSec: 150, supersetWithNext: false, optional: false, ...p,
});
const ex = { stepKg: 1.5, bodyweight: false };
const sets = (kg: number | null, ...reps: number[]) => reps.map((r) => ({ kg, reps: r }));

describe('evaluate (Formel aus dem Sheet)', () => {
  it('reduzieren, wenn ein Satz unter repMin liegt', () => {
    expect(evaluate(sets(60, 8, 6, 5), item({ repMin: 6, repMax: 8 }))).toBe('down');
  });
  it('steigern, wenn alle Sätze repMax erreichen', () => {
    expect(evaluate(sets(28.5, 10, 10, 10), item())).toBe('up');
    expect(evaluate(sets(28.5, 11, 10, 12), item())).toBe('up');
  });
  it('halten sonst', () => {
    expect(evaluate(sets(28.5, 10, 9, 8), item())).toBe('hold');
  });
  it('halten, wenn zu wenige Sätze geloggt sind', () => {
    expect(evaluate(sets(28.5, 10, 10), item())).toBe('hold');
  });
  it('mehr Sätze als geplant zählen auch', () => {
    expect(evaluate(sets(28.5, 10, 10, 10, 10), item())).toBe('up');
  });
  it('ohne Sätze keine Bewertung', () => {
    expect(evaluate([], item())).toBeNull();
  });
  it('repMin genau erreicht ist halten', () => {
    expect(evaluate(sets(60, 6, 6, 6), item({ repMin: 6, repMax: 8 }))).toBe('hold');
  });
});

describe('recommend', () => {
  const last = (s: { kg: number | null; reps: number }[]) => ({ date: '2026-12-02', sessionId: 'x', sets: s });

  it('ohne Historie: startKg mit Ziel repMin', () => {
    const r = recommend(item(), ex, null);
    expect(r.trend).toBe('new');
    expect(r.kg).toBe(28.5);
    expect(r.targets).toEqual([8, 8, 8]);
  });

  it('halten: gleiches Gewicht, pro Satz +1 bis repMax (Beispiel Latzug)', () => {
    const r = recommend(item(), ex, last(sets(28.5, 10, 9, 8)));
    expect(r.trend).toBe('hold');
    expect(r.kg).toBe(28.5);
    expect(r.targets).toEqual([10, 10, 9]);
  });

  it('halten mit fehlenden Sätzen nimmt den letzten Satz als Basis', () => {
    const r = recommend(item(), ex, last(sets(28.5, 9, 8)));
    expect(r.targets).toEqual([10, 9, 9]);
  });

  it('steigern: Gewicht + stepKg, Ziel repMin', () => {
    const r = recommend(item(), ex, last(sets(28.5, 10, 10, 10)));
    expect(r.trend).toBe('up');
    expect(r.kg).toBe(30);
    expect(r.targets).toEqual([8, 8, 8]);
  });

  it('reduzieren: Gewicht − stepKg, Ziel repMin', () => {
    const r = recommend(item({ repMin: 8, repMax: 10, sets: 3 }), { stepKg: 2.5, bodyweight: false }, last(sets(65, 5)));
    expect(r.trend).toBe('down');
    expect(r.kg).toBe(62.5);
    expect(r.targets).toEqual([8, 8, 8]);
  });

  it('Gewicht nie unter 0', () => {
    const r = recommend(item(), { stepKg: 5, bodyweight: false }, last(sets(2.5, 3, 3, 3)));
    expect(r.kg).toBe(0);
  });

  it('kleine Schritte werden sauber gerundet', () => {
    const r = recommend(item({ repMin: 10, repMax: 15 }), { stepKg: 1.25, bodyweight: false }, last(sets(5, 15, 15, 15)));
    expect(r.kg).toBe(6.25);
  });

  it('Arbeitsgewicht ist der schwerste Satz', () => {
    expect(workingKg(sets(60, 8).concat(sets(55, 8)))).toBe(60);
    expect(workingKg(sets(null, 8))).toBeNull();
  });

  it('Körpergewicht ohne Startgewicht: kein Gewicht, Steigern schlägt Zusatzgewicht vor', () => {
    const bw = { stepKg: 2.5, bodyweight: true };
    const fresh = recommend(item({ startKg: null, repMin: 15, repMax: 20, sets: 2 }), bw, null);
    expect(fresh.kg).toBeNull();
    const hold = recommend(item({ startKg: null, repMin: 15, repMax: 20, sets: 2 }), bw, last(sets(null, 18, 16)));
    expect(hold.kg).toBeNull();
    expect(hold.targets).toEqual([19, 17]);
    const up = recommend(item({ startKg: null, repMin: 15, repMax: 20, sets: 2 }), bw, last(sets(null, 20, 20)));
    expect(up.kg).toBe(2.5);
    const down = recommend(item({ startKg: null, repMin: 15, repMax: 20, sets: 2 }), bw, last(sets(null, 12, 10)));
    expect(down.kg).toBeNull();
  });
});

describe('lastPerformance', () => {
  const s = (id: string, date: string, exerciseId: string, reps: number[], startedAt = 0): Session => ({
    id, date, workoutId: 'w', startedAt, entries: [{ exerciseId, sets: sets(10, ...reps) }],
  });
  it('nimmt die letzte Einheit dieser Übung, unabhängig von der Einheit', () => {
    const list = [s('a', '2026-11-01', 'kabel-seitheben', [10]), s('b', '2026-11-20', 'kabel-seitheben', [12]), s('c', '2026-11-25', 'latzug', [8])];
    expect(lastPerformance(list, 'kabel-seitheben')?.sessionId).toBe('b');
  });
  it('überspringt Einträge ohne Sätze und eine ausgeschlossene Einheit', () => {
    const list = [s('a', '2026-11-01', 'x', [10]), { ...s('b', '2026-11-20', 'x', []), entries: [{ exerciseId: 'x', sets: [], skipped: true }] }];
    expect(lastPerformance(list, 'x')?.sessionId).toBe('a');
    expect(lastPerformance(list, 'x', 'a')).toBeNull();
  });
  it('gleiches Datum: späterer Start gewinnt', () => {
    const list = [s('a', '2026-11-01', 'x', [10], 100), s('b', '2026-11-01', 'x', [12], 200)];
    expect(lastPerformance(list, 'x')?.sessionId).toBe('b');
  });
});

describe('summarize', () => {
  it('zählt die Trends', () => {
    expect(summarize(['up', 'up', 'down', 'hold', 'hold', 'hold', 'new'])).toEqual({ up: 2, down: 1, hold: 3, fresh: 1 });
  });
});

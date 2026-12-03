import { describe, expect, it } from 'vitest';
import { sessionRecords } from './records';
import { e1rm, sessionsThisWeek, strengthSeries, weekStart } from './sessions';
import type { Session } from '../types';

const s = (id: string, date: string, exerciseId: string, sets: [number | null, number][]): Session => ({
  id, date, workoutId: 'w', entries: [{ exerciseId, sets: sets.map(([kg, reps]) => ({ kg, reps })) }],
});

describe('Rekorde', () => {
  const history = [s('a', '2026-11-01', 'latzug', [[27, 9], [27, 8]]), s('b', '2026-11-05', 'latzug', [[27, 9], [27, 9]])];
  it('mehr Wdh. beim gleichen Gewicht', () => {
    const now = s('c', '2026-11-09', 'latzug', [[27, 10], [27, 9]]);
    expect(sessionRecords([...history, now], now)).toEqual([{ exerciseId: 'latzug', kind: 'reps', kg: 27, reps: 10, prev: 9 }]);
  });
  it('neues Höchstgewicht geht vor', () => {
    const now = s('c', '2026-11-09', 'latzug', [[28.5, 8]]);
    expect(sessionRecords([...history, now], now)).toEqual([{ exerciseId: 'latzug', kind: 'kg', kg: 28.5, reps: 8, prev: 27 }]);
  });
  it('kein Rekord ohne Plus oder beim ersten Mal', () => {
    const same = s('c', '2026-11-09', 'latzug', [[27, 9]]);
    expect(sessionRecords([...history, same], same)).toEqual([]);
    const first = s('d', '2026-11-09', 'neu', [[10, 10]]);
    expect(sessionRecords([...history, first], first)).toEqual([]);
  });
  it('leichteres Gewicht zählt nur gegen gleich schwere oder schwerere Sätze', () => {
    const h = [s('a', '2026-11-01', 'x', [[30, 6], [25, 12]])];
    const now = s('b', '2026-11-05', 'x', [[25, 13]]);
    expect(sessionRecords([...h, now], now)[0]).toMatchObject({ kind: 'reps', kg: 25, reps: 13, prev: 12 });
  });
  it('Körpergewicht: mehr Wdh.', () => {
    const h = [s('a', '2026-11-01', 'bw', [[null, 15]])];
    const now = s('b', '2026-11-05', 'bw', [[null, 17]]);
    expect(sessionRecords([...h, now], now)[0]).toMatchObject({ kind: 'reps', kg: null, reps: 17, prev: 15 });
  });
});

describe('Kraftverlauf', () => {
  it('e1RM nach Epley', () => {
    expect(e1rm({ kg: 30, reps: 10 })).toBe(40);
    expect(e1rm({ kg: null, reps: 10 })).toBeNull();
  });
  it('steigt auch, wenn nur die Wdh. steigen', () => {
    const list = [s('a', '2026-11-01', 'l', [[27, 8], [27, 8]]), s('b', '2026-11-05', 'l', [[27, 9], [27, 8]]), s('c', '2026-11-09', 'l', [[27, 10]])];
    const v = strengthSeries(list, 'l').map((p) => Math.round(p.value * 10) / 10);
    expect(v).toEqual([34.2, 35.1, 36]);
  });
  it('Körpergewicht: Wdh. als Wert', () => {
    expect(strengthSeries([s('a', '2026-11-01', 'bw', [[null, 12], [null, 15]])], 'bw')[0].value).toBe(15);
  });
});

describe('Woche', () => {
  it('Montag als Wochenstart', () => {
    expect(weekStart(new Date(2026, 11, 3))).toBe('2026-11-30'); // Do → Mo
    expect(weekStart(new Date(2026, 11, 6))).toBe('2026-11-30'); // So → Mo
    expect(weekStart(new Date(2026, 10, 30))).toBe('2026-11-30');
  });
  it('zählt Einheiten mit Sätzen ab Montag', () => {
    const list = [s('a', '2026-11-29', 'x', [[10, 10]]), s('b', '2026-11-30', 'x', [[10, 10]]), s('c', '2026-12-02', 'x', []), s('d', '2026-12-03', 'x', [[10, 10]])];
    expect(sessionsThisWeek(list, new Date(2026, 11, 3))).toBe(2);
  });
});

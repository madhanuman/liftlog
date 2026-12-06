import { describe, expect, it } from 'vitest';
import { assess, deloadSets, evaluate, jumpHint, lastPerformance, recentPerformances, recommend, recommendFor, stallCount, summarize, workingKg } from './progression';
import type { PlanItem, Session } from '../types';

const item = (p: Partial<PlanItem> = {}): PlanItem => ({
  exerciseId: 'latzug', sets: 3, repMin: 8, repMax: 10, startKg: 28.5, restSec: 150, supersetWithNext: false, optional: false, ...p,
});
const ex = { stepKg: 1.5, bodyweight: false };
const sets = (kg: number | null, ...reps: number[]) => reps.map((r) => ({ kg, reps: r }));

describe('evaluate (Double Progression)', () => {
  it('reduzieren, wenn Satz 1 unter repMin liegt', () => {
    expect(assess(sets(65, 5, 5, 4), item())).toEqual({ trend: 'down', reason: 'first-set' });
  });
  it('ein schwacher späterer Satz ist noch kein Grund zu reduzieren', () => {
    expect(assess(sets(60, 8, 6, 5), item({ repMin: 6, repMax: 8 }))).toEqual({ trend: 'hold', reason: 'fatigue' });
    expect(evaluate(sets(28.5, 10, 10, 7), item())).toBe('hold');
  });
  it('zweimal in Folge beim gleichen Gewicht unter repMin: reduzieren', () => {
    const prev = { sets: sets(28.5, 10, 9, 7), range: item() };
    expect(assess(sets(28.5, 10, 8, 7), item(), prev)).toEqual({ trend: 'down', reason: 'twice' });
  });
  it('zweimal unter repMin, aber mehr Wdh. als davor: halten statt reduzieren', () => {
    const range = item({ repMin: 10, repMax: 15 });
    const prev = { sets: sets(6.25, 10, 9, 8), range };
    expect(assess(sets(6.25, 11, 10, 9), range, prev)).toEqual({ trend: 'hold', reason: 'progress' });
  });
  it('erste Einheit nach einer Steigerung: Satz 1 knapp unter repMin hält', () => {
    const range = item({ repMin: 10, repMax: 15 });
    const prev = { sets: sets(5, 15, 15, 14), range };
    expect(assess(sets(6.25, 9, 8, 8), range, prev)).toEqual({ trend: 'hold', reason: 'new-weight' });
    expect(assess(sets(6.25, 8, 8, 7), range, prev)).toEqual({ trend: 'hold', reason: 'new-weight' });
  });
  it('nach einer Steigerung deutlich unter repMin: trotzdem reduzieren', () => {
    const range = item({ repMin: 10, repMax: 15 });
    const prev = { sets: sets(5, 15, 15, 14), range };
    expect(assess(sets(6.25, 7, 7, 6), range, prev)).toEqual({ trend: 'down', reason: 'first-set' });
  });
  it('Satz 1 knapp unter repMin beim gleichen Gewicht: halten nur mit Fortschritt', () => {
    const range = item({ repMin: 10, repMax: 15 });
    const prev = { sets: sets(6.25, 9, 8, 8), range };
    expect(assess(sets(6.25, 9, 9, 8), range, prev)).toEqual({ trend: 'hold', reason: 'progress' });
    expect(assess(sets(6.25, 9, 8, 8), range, prev)).toEqual({ trend: 'down', reason: 'first-set' });
  });
  it('anderes Gewicht davor zählt nicht als «zweimal»', () => {
    const prev = { sets: sets(27, 10, 9, 7), range: item() };
    expect(evaluate(sets(28.5, 10, 8, 7), item(), prev)).toBe('hold');
  });
  it('steigern, wenn alle Sätze repMax erreichen', () => {
    expect(evaluate(sets(28.5, 10, 10, 10), item())).toBe('up');
    expect(evaluate(sets(28.5, 11, 10, 12), item())).toBe('up');
  });
  it('steigern mit 1 Wdh. Spielraum ab 2 Sätzen', () => {
    expect(evaluate(sets(60, 8, 8, 7), item({ repMin: 6, repMax: 8 }))).toBe('up');
    expect(evaluate(sets(60, 8, 7, 7), item({ repMin: 6, repMax: 8 }))).toBe('hold');
    expect(evaluate(sets(60, 12, 7, 7), item({ repMin: 6, repMax: 8 }))).toBe('hold'); // Überschuss gleicht nichts aus
  });
  it('kein Spielraum bei nur einem Satz', () => {
    expect(evaluate(sets(60, 9), item({ sets: 1 }))).toBe('hold');
    expect(evaluate(sets(60, 10), item({ sets: 1 }))).toBe('up');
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

describe('Bewertung mit den Planwerten der letzten Einheit', () => {
  const perf = (reps: number[], p: { plannedSets: number; repMin: number; repMax: number }) => ({ date: 'd', sessionId: 's', sets: sets(35, ...reps), ...p });
  it('2 × 12 in Limbs A (2 Sätze) zählt in Limbs B (3 Sätze) als Ziel erreicht', () => {
    const r = recommend(item({ sets: 3, repMin: 10, repMax: 12 }), { stepKg: 2.5, bodyweight: false }, perf([12, 12], { plannedSets: 2, repMin: 10, repMax: 12 }));
    expect(r.trend).toBe('up');
    expect(r.kg).toBe(37.5);
    expect(r.targets).toEqual([10, 10, 10]);
  });
  it('ohne gespeicherte Planwerte gilt der aktuelle Plan', () => {
    const r = recommend(item({ sets: 3, repMin: 10, repMax: 12 }), { stepKg: 2.5, bodyweight: false }, { date: 'd', sessionId: 's', sets: sets(35, 12, 12) });
    expect(r.trend).toBe('hold');
  });
});

describe('Stillstand', () => {
  const p = (kg: number, ...reps: number[]) => ({ date: 'd', sessionId: String(Math.random()), sets: sets(kg, ...reps) });
  it('3 Einheiten gleiches Gewicht ohne Plus', () => {
    expect(stallCount([p(60, 8, 7, 6), p(60, 8, 6, 6), p(60, 8, 7, 6)], 3)).toBe(3);
  });
  it('Plus bei den Wdh. ist kein Stillstand', () => {
    expect(stallCount([p(60, 8, 7, 7), p(60, 8, 7, 6), p(60, 8, 7, 6)], 3)).toBe(0);
  });
  it('anderes Gewicht oder zu wenig Einheiten: kein Stillstand', () => {
    expect(stallCount([p(60, 8, 7, 6), p(57.5, 8, 7, 6), p(60, 8, 7, 6)], 3)).toBe(0);
    expect(stallCount([p(60, 8, 7, 6), p(60, 8, 7, 6)], 3)).toBe(0);
  });
  it('recommend meldet den Stillstand beim Halten', () => {
    const r = recommend(item({ repMin: 6, repMax: 8 }), { stepKg: 2.5, bodyweight: false }, [p(60, 8, 7, 6), p(60, 8, 7, 6), p(60, 8, 7, 6)]);
    expect(r.trend).toBe('hold');
    expect(r.stalled).toBe(3);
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

describe('recentPerformances / recommendFor', () => {
  const s = (id: string, date: string, reps: number[], kg = 28.5): Session => ({
    id, date, workoutId: 'w', entries: [{ exerciseId: 'latzug', sets: sets(kg, ...reps), plannedSets: 3, repMin: 8, repMax: 10 }],
  });
  it('liefert die letzten Einheiten mit Planwerten, neueste zuerst', () => {
    const list = [s('a', '2026-11-01', [10, 9, 7]), s('b', '2026-11-05', [10, 8, 7]), s('c', '2026-11-09', [9, 9, 9], 30)];
    const r = recentPerformances(list, 'latzug', 2);
    expect(r.map((x) => x.sessionId)).toEqual(['c', 'b']);
    expect(r[0].repMax).toBe(10);
  });
  it('zweimal in Folge unter repMin über den Verlauf', () => {
    const list = [s('a', '2026-11-01', [10, 9, 7]), s('b', '2026-11-05', [10, 8, 7])];
    const r = recommendFor(item(), { id: 'latzug', ...ex }, list);
    expect(r.trend).toBe('down');
    expect(r.reason).toBe('twice');
    expect(r.kg).toBe(27);
  });
});

describe('jumpHint (grosser Gewichtssprung)', () => {
  const seit = item({ exerciseId: 'kabel-seitheben', repMin: 10, repMax: 15, startKg: 5 });
  const at = (kg: number): Session => ({ id: 'a', date: '2026-12-01', workoutId: 'w', entries: [{ exerciseId: 'kabel-seitheben', sets: sets(kg, 12, 11, 10) }] });
  it('Schritt 1.25 kg bei 5 kg (25 %): Bereich 10–20 vorschlagen', () => {
    expect(jumpHint(seit, { id: 'kabel-seitheben', stepKg: 1.25 }, [])).toEqual({ pct: 25, repMin: 10, repMax: 20 });
  });
  it('nimmt das Gewicht der letzten Einheit statt des Startgewichts', () => {
    expect(jumpHint(seit, { id: 'kabel-seitheben', stepKg: 1.25 }, [at(10)])).toBeNull(); // 12.5 %
    expect(jumpHint(seit, { id: 'kabel-seitheben', stepKg: 1.25 }, [at(7.5)])).toEqual({ pct: 17, repMin: 10, repMax: 17 });
  });
  it('kleiner Sprung oder schon breiter Bereich: kein Hinweis', () => {
    expect(jumpHint(item(), { id: 'latzug', stepKg: 1.5 }, [])).toBeNull(); // 5 %
    expect(jumpHint({ ...seit, repMax: 20 }, { id: 'kabel-seitheben', stepKg: 1.25 }, [])).toBeNull();
  });
  it('ohne Gewicht (Körpergewicht, kein Start) kein Hinweis', () => {
    expect(jumpHint({ ...seit, startKg: null }, { id: 'kabel-seitheben', stepKg: 2.5 }, [])).toBeNull();
  });
});

describe('Wiedereinstieg nach langer Pause', () => {
  const s = (id: string, date: string, reps: number[], kg = 60, exerciseId = 'bank'): Session => ({
    id, date, workoutId: 'w', entries: [{ exerciseId, sets: sets(kg, ...reps), plannedSets: 3, repMin: 6, repMax: 8 }],
  });
  const bank = item({ exerciseId: 'bank', repMin: 6, repMax: 8, startKg: 60 });
  const bankEx = { id: 'bank', stepKg: 2.5, bodyweight: false };

  it('ab 14 Tagen ohne Training: rund 10 % leichter, auf den Schritt gerundet, Ziel repMin', () => {
    const r = recommendFor(bank, bankEx, [s('a', '2026-11-01', [8, 7, 7])], { today: '2026-11-15' });
    expect(r).toMatchObject({ trend: 'down', reason: 'comeback', kg: 55, targets: [6, 6, 6], gapDays: 14 });
  });
  it('13 Tage: normale Empfehlung', () => {
    const r = recommendFor(bank, bankEx, [s('a', '2026-11-01', [8, 7, 7])], { today: '2026-11-14' });
    expect(r.reason).not.toBe('comeback');
    expect(r.kg).toBe(60);
  });
  it('zählt die Pause vom ganzen Training, nicht pro Übung (seltene optionale Einheit)', () => {
    const list = [s('a', '2026-11-01', [8, 7, 7]), s('b', '2026-11-19', [10, 10, 10], 30, 'latzug')];
    expect(recommendFor(bank, bankEx, list, { today: '2026-11-22' }).reason).not.toBe('comeback');
  });
  it('war ↑ fällig: trotzdem vom letzten Gewicht aus leichter', () => {
    expect(recommendFor(bank, bankEx, [s('a', '2026-11-01', [8, 8, 8])], { today: '2026-11-20' }).kg).toBe(55);
  });
  it('kleines Gewicht mit grossem Schritt: Gewicht halten statt einen ganzen Schritt runter', () => {
    const seit = item({ exerciseId: 'seit', repMin: 10, repMax: 15, startKg: 5 });
    const r = recommendFor(seit, { id: 'seit', stepKg: 1.25, bodyweight: false }, [s('a', '2026-11-01', [12, 11, 10], 5, 'seit')], { today: '2026-11-20' });
    expect(r).toMatchObject({ trend: 'hold', reason: 'comeback', kg: 5, targets: [10, 10, 10] });
  });
  it('ohne heutiges Datum (z.B. Vorschau im Abschluss) kein Wiedereinstieg', () => {
    expect(recommendFor(bank, bankEx, [s('a', '2026-11-01', [8, 7, 7])]).kg).toBe(60);
  });
});

describe('Leichte Woche und Erholung', () => {
  const s = (id: string, date: string, reps: number[], kg = 60, extra: Partial<Session> = {}): Session => ({
    id, date, workoutId: 'w', entries: [{ exerciseId: 'bank', sets: sets(kg, ...reps), plannedSets: 3, repMin: 6, repMax: 8 }], ...extra,
  });
  const bank = item({ exerciseId: 'bank', repMin: 6, repMax: 8, startKg: 60 });
  const bankEx = { id: 'bank', stepKg: 2.5, bodyweight: false };
  const stalled = [s('a', '2026-11-02', [8, 7, 6]), s('b', '2026-11-05', [8, 7, 6]), s('c', '2026-11-09', [8, 6, 6])];

  it('halbe Sätze, aufgerundet, mindestens 1', () => {
    expect([1, 2, 3, 4, 5].map(deloadSets)).toEqual([1, 1, 2, 2, 3]);
  });
  it('gleiches Gewicht statt steigern, Ziel repMin', () => {
    const r = recommendFor(bank, bankEx, [s('a', '2026-11-02', [8, 8, 8])], { deload: true });
    expect(r).toMatchObject({ trend: 'hold', kg: 60, targets: [6, 6, 6], reason: 'deload', stalled: 0 });
  });
  it('war ↓ fällig: das leichtere Gewicht bleibt', () => {
    expect(recommendFor(bank, bankEx, [s('a', '2026-11-02', [5, 5, 5])], { deload: true })).toMatchObject({ trend: 'down', kg: 57.5, reason: 'deload' });
  });
  it('ohne Historie: normale Empfehlung', () => {
    expect(recommendFor(bank, bankEx, [], { deload: true })).toMatchObject({ trend: 'new', kg: 60, reason: null });
  });
  it('Einheiten der leichten Woche zählen nicht für die Progression', () => {
    const list = [s('a', '2026-11-02', [8, 8, 8]), s('d', '2026-11-05', [6, 6], 60, { deload: true })];
    expect(recentPerformances(list, 'bank').map((p) => p.sessionId)).toEqual(['a']);
    expect(recommendFor(bank, bankEx, list)).toMatchObject({ trend: 'up', kg: 62.5 });
  });
  it('markiert Einheiten vor einer Erholung', () => {
    const list = [...stalled, s('d', '2026-11-12', [6, 6], 60, { deload: true }), s('e', '2026-11-16', [8, 7, 7])];
    expect(recentPerformances(list, 'bank').map((p) => [p.sessionId, !!p.beforeBreak])).toEqual([['e', false], ['c', true], ['b', true]]);
  });
  it('Stillstand zählt nur seit der letzten Erholung (leichte Woche oder mehr als 7 Tage Pause)', () => {
    expect(recommendFor(bank, bankEx, stalled).stalled).toBe(3);
    expect(recommendFor(bank, bankEx, [...stalled, s('d', '2026-11-12', [6, 6], 60, { deload: true })]).stalled).toBe(0);
    expect(recommendFor(bank, bankEx, [...stalled, s('e', '2026-11-18', [8, 6, 6])]).stalled).toBe(0);
    expect(recommendFor(bank, bankEx, [...stalled, s('e', '2026-11-16', [8, 6, 6])]).stalled).toBe(3);
  });
  it('seit mehr als 7 Tagen kein Training: kein Stillstand-Tipp', () => {
    expect(recommendFor(bank, bankEx, stalled, { today: '2026-11-17' }).stalled).toBe(0);
    expect(recommendFor(bank, bankEx, stalled, { today: '2026-11-16' }).stalled).toBe(3);
  });
});

describe('Grundgewicht: Verlauf auf die aktuelle Maschine umgerechnet', () => {
  const press = item({ exerciseId: 'beinpresse', repMin: 8, repMax: 12, startKg: 40 });
  const s = (id: string, date: string, kg: number, reps: number[], baseKg?: number): Session => ({
    id, date, workoutId: 'w',
    entries: [{ exerciseId: 'beinpresse', sets: sets(kg, ...reps), plannedSets: 3, repMin: 8, repMax: 12, ...(baseKg != null ? { baseKg } : {}) }],
  });
  const hack = { id: 'beinpresse', stepKg: 2.5, bodyweight: false, baseKg: 27.5 };

  it('gleiche Maschine oder ältere Einträge: Scheiben wie eingetragen', () => {
    expect(lastPerformance([s('a', '2026-12-01', 40, [10, 10, 9])], hack)!.sets[0].kg).toBe(40);
    expect(lastPerformance([s('a', '2026-12-01', 40, [10, 10, 9], 27.5)], hack)!.sets[0].kg).toBe(40);
  });
  it('andere Maschine: gleiches Gesamtgewicht, auf den Schritt gerundet', () => {
    const hist = [s('a', '2026-12-01', 40, [10, 10, 9], 27.5)];
    expect(lastPerformance(hist, { ...hack, baseKg: 0 })!.sets[0].kg).toBe(67.5);
    expect(lastPerformance(hist, { ...hack, baseKg: 8 })!.sets[0].kg).toBe(60); // 67.5 − 8 = 59.5 → 60
    expect(recommendFor(press, { ...hack, baseKg: 0 }, hist).kg).toBe(67.5);
  });
  it('Wiedereinstieg: 10 % vom Gesamtgewicht', () => {
    // 40 + 27.5 = 67.5 → 10 % ≈ 6.75 → 3 Schritte = 7.5 → 32.5 kg Scheiben
    expect(recommendFor(press, hack, [s('a', '2026-11-01', 40, [10, 10, 9], 27.5)], { today: '2026-11-20' }).kg).toBe(32.5);
  });
  it('grosser Sprung zählt vom Gesamtgewicht', () => {
    // 2.5 kg auf 10 kg Scheiben = 25 %, auf 10 + 27.5 kg gesamt nur 7 %
    const leg = { repMin: 8, repMax: 12, startKg: 10 };
    expect(jumpHint(leg, { id: 'beinpresse', stepKg: 2.5 }, [])).toMatchObject({ pct: 25 });
    expect(jumpHint(leg, { id: 'beinpresse', stepKg: 2.5, baseKg: 27.5 }, [])).toBeNull();
  });
});

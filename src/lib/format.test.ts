import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, fmtClock, fmtDateLong, fmtDateRel, fmtKg, fmtStamp, fmtTime, fmtTimer, parseKg, recommendationText, shortName, splitName } from './format';
import { recommend, recommendFor } from './progression';
import type { PlanItem } from '../types';

describe('Format', () => {
  it('kg mit Punkt', () => {
    expect(fmtKg(28.5)).toBe('28.5');
    expect(fmtKg(30)).toBe('30');
    expect(fmtKg(16.25)).toBe('16.25');
    expect(parseKg('28,5')).toBe(28.5);
    expect(parseKg('abc')).toBeNull();
  });
  it('Datum de-CH', () => {
    expect(fmtDateLong('2026-12-03')).toBe('Do, 3. Dezember');
    expect(fmtDateRel('2026-12-02', new Date(2026, 11, 3))).toBe('Gestern');
    expect(fmtDateRel('2026-11-29', new Date(2026, 11, 3))).toBe('So, 29. Nov');
  });
  it('Zeiten', () => {
    expect(fmtClock(18 * 60 + 42)).toBe('18:42');
    expect(fmtClock(3600 + 4 * 60 + 12)).toBe('1:04:12');
    expect(fmtTimer(107)).toBe('01:47');
    expect(fmtTimer(106.2)).toBe('01:47');
  });
  it('Uhrzeit für «weiter um», aufgerundet', () => {
    expect(fmtTime(new Date(2026, 11, 3, 16, 42, 0).getTime())).toBe('16:42');
    expect(fmtTime(new Date(2026, 11, 3, 16, 42, 10).getTime())).toBe('16:43');
    expect(fmtTime(new Date(2026, 11, 3, 9, 5, 0).getTime())).toBe('09:05');
  });
  it('Namen', () => {
    expect(splitName('Latzug (neutraler Griff)')).toEqual({ base: 'Latzug', detail: 'neutraler Griff' });
    expect(shortName({ name: 'Kabel-Seitheben' })).toBe('Kabel-Seitheben');
    expect(shortName({ name: 'Kabel-Seitheben', short: 'Seitheben' })).toBe('Seitheben');
  });
  it('kein ß in Texten', () => {
    const item: PlanItem = { exerciseId: 'l', sets: 3, repMin: 8, repMax: 10, startKg: 28.5, restSec: 150, supersetWithNext: false, optional: false };
    const ex = { stepKg: 1.5, bodyweight: false };
    const t = recommendationText(recommend(item, ex, { date: 'd', sessionId: 's', sets: [10, 9, 8].map((reps) => ({ kg: 28.5, reps })) }), item, ex);
    expect(t.text).toBe('Letztes Mal 10 · 9 · 8. Schaffst du 3 × 10 (1 Wdh. darf fehlen), gehst du nächstes Mal auf 30 kg.');
    expect(t.chip).toEqual({ label: '↑ +1 Wdh.', tone: 'up' });
    expect(t.text).not.toMatch(/ß/);
  });
  it('Texte für ↓, schwachen Satz und Stillstand', () => {
    const item: PlanItem = { exerciseId: 'l', sets: 3, repMin: 8, repMax: 10, startKg: 28.5, restSec: 150, supersetWithNext: false, optional: false };
    const ex = { stepKg: 1.5, bodyweight: false };
    const perf = (...reps: number[]) => ({ date: 'd', sessionId: Math.random().toString(), sets: reps.map((r) => ({ kg: 28.5, reps: r })) });
    expect(recommendationText(recommend(item, ex, perf(7, 7, 6)), item, ex).text).toBe('Letztes Mal 7 · 7 · 6. Satz 1 unter 8 Wdh., darum 27 kg und wieder 8+ Wdh.');
    expect(recommendationText(recommend(item, ex, [perf(10, 9, 7), perf(10, 9, 7)]), item, ex).text).toBe('Letztes Mal 10 · 9 · 7. Zweimal in Folge unter 8 Wdh., darum 27 kg und wieder 8+ Wdh.');
    expect(recommendationText(recommend(item, ex, perf(10, 9, 7)), item, ex).text).toBe('Letztes Mal 10 · 9 · 7. Ein schwacher Satz ist okay, nochmals 28.5 kg.');
    const stall = recommendationText(recommend(item, ex, [perf(9, 8, 8), perf(9, 8, 8), perf(9, 8, 8)]), item, ex);
    expect(stall.chip).toEqual({ label: '→ Stillstand', tone: 'hold' });
    expect(stall.text).toBe('Letztes Mal 9 · 8 · 8. Seit 3 Einheiten 28.5 kg ohne Plus. Tipp: 10 % leichter neu aufbauen oder Übung ersetzen.');
  });
  it('Texte, wenn es trotz zu wenig Wdh. vorwärts geht', () => {
    const item: PlanItem = { exerciseId: 'k', sets: 3, repMin: 10, repMax: 15, startKg: 5, restSec: null, supersetWithNext: false, optional: false };
    const ex = { stepKg: 1.25, bodyweight: false };
    const perf = (kg: number, ...reps: number[]) => ({ date: 'd', sessionId: Math.random().toString(), sets: reps.map((r) => ({ kg, reps: r })) });
    expect(recommendationText(recommend(item, ex, [perf(6.25, 9, 8, 8), perf(5, 15, 15, 15)]), item, ex).text).toBe(
      'Letztes Mal 9 · 8 · 8. Erstes Mal mit diesem Gewicht, knapp unter 10 Wdh. ist okay. Nochmals 6.25 kg.',
    );
    expect(recommendationText(recommend(item, ex, [perf(6.25, 11, 10, 9), perf(6.25, 10, 9, 8)]), item, ex).text).toBe(
      'Letztes Mal 11 · 10 · 9. Mehr Wdh. als davor, darum nochmals 6.25 kg.',
    );
  });
  it('Text beim Wiedereinstieg nach langer Pause', () => {
    const item: PlanItem = { exerciseId: 'b', sets: 3, repMin: 6, repMax: 8, startKg: 60, restSec: 180, supersetWithNext: false, optional: false };
    const ex = { id: 'b', stepKg: 2.5, bodyweight: false };
    const sess = (kg: number, reps: number[]) => [{ id: 'a', date: '2026-11-01', workoutId: 'w', entries: [{ exerciseId: 'b', sets: reps.map((r) => ({ kg, reps: r })) }] }];
    const down = recommendationText(recommendFor(item, ex, sess(60, [8, 7, 7]), { today: '2026-11-19' }), item, ex);
    expect(down.chip).toEqual({ label: 'Wiedereinstieg', tone: 'hold' });
    expect(down.text).toBe('Letztes Training vor 18 Tagen. Zum Wiedereinstieg 55 kg (rund 10 % leichter), Ziel 3 × 6.');
    const small = { ...item, repMin: 10, repMax: 15 };
    const smallEx = { id: 'b', stepKg: 1.25, bodyweight: false };
    expect(recommendationText(recommendFor(small, smallEx, sess(5, [12, 11, 10]), { today: '2026-11-19' }), small, smallEx).text).toBe(
      'Letztes Training vor 18 Tagen. Zum Wiedereinstieg nochmals 5 kg, Ziel 3 × 10.',
    );
  });
  it('Tage zwischen zwei Daten, Datum plus Tage (auch über Sommerzeit und Jahreswechsel)', () => {
    expect(daysBetween('2026-12-01', '2026-12-04')).toBe(3);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(addDays('2026-12-28', 6)).toBe('2027-01-03');
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
  });
  it('Text in der leichten Woche', () => {
    const item: PlanItem = { exerciseId: 'b', sets: 2, repMin: 6, repMax: 8, startKg: 60, restSec: 180, supersetWithNext: false, optional: false };
    const ex = { id: 'b', stepKg: 2.5, bodyweight: false };
    const sess = [{ id: 'a', date: '2026-11-01', workoutId: 'w', entries: [{ exerciseId: 'b', sets: [8, 8, 8].map((r) => ({ kg: 60, reps: r })) }] }];
    const t = recommendationText(recommendFor(item, ex, sess, { deload: true }), item, ex);
    expect(t.chip).toEqual({ label: 'Leichte Woche', tone: 'hold' });
    expect(t.text).toBe('Heute 2 Sätze mit 60 kg, je 6 Wdh., nicht bis ans Limit.');
    const one = { ...item, sets: 1 };
    expect(recommendationText(recommendFor(one, ex, sess, { deload: true }), one, ex).text).toBe('Heute 1 Satz mit 60 kg, je 6 Wdh., nicht bis ans Limit.');
  });
  it('Neue Übung ohne Werte', () => {
    const item: PlanItem = { exerciseId: 'x', sets: 3, repMin: 6, repMax: 8, startKg: null, restSec: null, supersetWithNext: false, optional: false };
    expect(recommendationText(recommend(item, { stepKg: 2.5, bodyweight: false }, null), item, { stepKg: 2.5, bodyweight: false }).text).toBe('Noch keine Werte. Startgewicht wählen, Ziel 3 × 6.');
    expect(recommendationText(recommend(item, { stepKg: 2.5, bodyweight: true }, null), item, { stepKg: 2.5, bodyweight: true }).text).toBe('Noch keine Werte. Start mit Körpergewicht, Ziel 3 × 6.');
    const withKg = { ...item, startKg: 20 };
    expect(recommendationText(recommend(withKg, { stepKg: 2.5, bodyweight: false }, null), withKg, { stepKg: 2.5, bodyweight: false }).text).toBe('Noch keine Werte. Start mit 20 kg, Ziel 3 × 6.');
  });
});

describe('fmtStamp (Version in den Einstellungen)', () => {
  it('Datum und Uhrzeit in Ortszeit, Minuten zweistellig', () => {
    expect(fmtStamp(new Date(2026, 11, 8, 14, 5).toISOString())).toBe('8.12.2026, 14:05');
    expect(fmtStamp(new Date(2027, 0, 31, 9, 0).toISOString())).toBe('31.1.2027, 09:00');
  });
  it('ohne gültige Zeit: leer', () => {
    expect(fmtStamp('')).toBe('');
  });
});

describe('listName', () => {
  it('zeigt den Zusatz nur bei gleichem Grundnamen', async () => {
    const { listName } = await import('./format');
    const all = [
      { id: 'a', name: 'Latzug (neutraler Griff)' },
      { id: 'b', name: 'Latzug (breiter Griff)' },
      { id: 'c', name: 'Bayesian Curl (Kabel)' },
    ];
    expect(listName(all[0], all)).toBe('Latzug · neutraler Griff');
    expect(listName(all[1], all)).toBe('Latzug · breiter Griff');
    expect(listName(all[2], all)).toBe('Bayesian Curl');
  });
});

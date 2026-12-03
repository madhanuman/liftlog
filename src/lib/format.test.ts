import { describe, expect, it } from 'vitest';
import { fmtClock, fmtDateLong, fmtDateRel, fmtKg, fmtTimer, parseKg, recommendationText, shortName, splitName } from './format';
import { recommend } from './progression';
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
  it('Namen', () => {
    expect(splitName('Latzug (neutraler Griff)')).toEqual({ base: 'Latzug', detail: 'neutraler Griff' });
    expect(shortName({ name: 'Kabel-Seitheben' })).toBe('Kabel-Seitheben');
    expect(shortName({ name: 'Kabel-Seitheben', short: 'Seitheben' })).toBe('Seitheben');
  });
  it('kein ß in Texten', () => {
    const item: PlanItem = { exerciseId: 'l', sets: 3, repMin: 8, repMax: 10, startKg: 28.5, restSec: 150, supersetWithNext: false, optional: false };
    const ex = { stepKg: 1.5, bodyweight: false };
    const t = recommendationText(recommend(item, ex, { date: 'd', sessionId: 's', sets: [10, 9, 8].map((reps) => ({ kg: 28.5, reps })) }), item, ex);
    expect(t.text).toBe('Letztes Mal 10 · 9 · 8. Schaffst du 3 × 10, gehst du nächstes Mal auf 30 kg.');
    expect(t.chip).toEqual({ label: '↑ +1 Wdh.', tone: 'up' });
    expect(t.text).not.toMatch(/ß/);
  });
  it('Neue Übung ohne Werte', () => {
    const item: PlanItem = { exerciseId: 'x', sets: 3, repMin: 6, repMax: 8, startKg: null, restSec: null, supersetWithNext: false, optional: false };
    expect(recommendationText(recommend(item, { stepKg: 2.5, bodyweight: false }, null), item, { stepKg: 2.5, bodyweight: false }).text).toBe('Noch keine Werte. Startgewicht wählen, Ziel 3 × 6.');
    expect(recommendationText(recommend(item, { stepKg: 2.5, bodyweight: true }, null), item, { stepKg: 2.5, bodyweight: true }).text).toBe('Noch keine Werte. Start mit Körpergewicht, Ziel 3 × 6.');
    const withKg = { ...item, startKg: 20 };
    expect(recommendationText(recommend(withKg, { stepKg: 2.5, bodyweight: false }, null), withKg, { stepKg: 2.5, bodyweight: false }).text).toBe('Noch keine Werte. Start mit 20 kg, Ziel 3 × 6.');
  });
});

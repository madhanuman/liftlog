import { describe, expect, it } from 'vitest';
import { deloadActive, deloadAdvice, endDeloadPatch, snoozeDeloadPatch, startDeloadPatch } from './deload';
import { addDays } from './format';
import { DEFAULT_SETTINGS, type Exercise, type Plan, type PlanItem, type Session, type Settings } from '../types';

const ids = ['a', 'b', 'c', 'd'];
const ex = (id: string): Exercise => ({ id, name: id, muscle: 'Brust', image: null, stepKg: 2.5, bodyweight: false });
const item = (exerciseId: string): PlanItem => ({ exerciseId, sets: 3, repMin: 6, repMax: 8, startKg: 60, restSec: null, supersetWithNext: false, optional: false });
const plan: Plan = {
  version: 1,
  cycle: ['w'],
  finishImage: null,
  exercises: ids.map(ex),
  workouts: [{ id: 'w', name: 'W', kind: '', image: null, optionalInCycle: false, items: ids.map(item) }],
};
const sess = (id: string, date: string, exIds: string[], reps = [8, 7, 6], extra: Partial<Session> = {}): Session => ({
  id,
  date,
  workoutId: 'w',
  entries: exIds.map((exerciseId) => ({ exerciseId, sets: reps.map((r) => ({ kg: 60, reps: r })), plannedSets: 3, repMin: 6, repMax: 8 })),
  ...extra,
});
const settings = (p: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...p });

// a, b, c: dreimal 60 kg ohne Plus → Stillstand
const stalled = [sess('s1', '2026-11-23', ['a', 'b', 'c']), sess('s2', '2026-11-26', ['a', 'b', 'c']), sess('s3', '2026-11-30', ['a', 'b', 'c'])];
// 8 Wochen, Mo + Do, nur Übung a (kein Stillstand möglich)
const weeks = (n: number, start = '2026-10-05') => Array.from({ length: n * 2 }, (_, i) => sess(`w${i}`, addDays(start, Math.floor(i / 2) * 7 + (i % 2) * 3), ['a']));

describe('leichte Woche aktiv', () => {
  it('bis und mit dem letzten Tag', () => {
    expect(deloadActive(settings({ deloadUntil: '2026-12-10' }), '2026-12-10')).toBe(true);
    expect(deloadActive(settings({ deloadUntil: '2026-12-10' }), '2026-12-11')).toBe(false);
    expect(deloadActive(settings(), '2026-12-10')).toBe(false);
  });
  it('Starten (7 Tage), Später (7 Tage Ruhe), Beenden', () => {
    expect(startDeloadPatch('2026-12-04')).toEqual({ deloadUntil: '2026-12-10', deloadSnoozeUntil: null });
    expect(snoozeDeloadPatch('2026-12-04')).toEqual({ deloadSnoozeUntil: '2026-12-11' });
    expect(endDeloadPatch('2026-12-06')).toEqual({ deloadUntil: null, deloadSnoozeUntil: '2026-12-13' });
  });
});

describe('Vorschlag leichte Woche', () => {
  it('ab 3 Übungen im Stillstand', () => {
    expect(deloadAdvice(plan, stalled, settings(), '2026-12-01')).toEqual({ reason: 'stall', exerciseIds: ['a', 'b', 'c'] });
  });
  it('2 Übungen im Stillstand reichen nicht', () => {
    const two = stalled.map((s) => ({ ...s, entries: s.entries.slice(0, 2) }));
    expect(deloadAdvice(plan, two, settings(), '2026-12-01')).toBeNull();
  });
  it('nicht während der leichten Woche und nach «Später» erst ab dem Datum wieder', () => {
    expect(deloadAdvice(plan, stalled, settings({ deloadUntil: '2026-12-03' }), '2026-12-01')).toBeNull();
    expect(deloadAdvice(plan, stalled, settings({ deloadSnoozeUntil: '2026-12-05' }), '2026-12-04')).toBeNull();
    expect(deloadAdvice(plan, stalled, settings({ deloadSnoozeUntil: '2026-12-05' }), '2026-12-05')).not.toBeNull();
  });
  it('nach einer Einheit der leichten Woche beginnt alles von vorne', () => {
    const after = [...stalled, sess('d1', '2026-12-02', ['a', 'b', 'c'], [6, 6], { deload: true })];
    expect(deloadAdvice(plan, after, settings(), '2026-12-03')).toBeNull();
  });
  it('wer seit mehr als 7 Tagen nicht trainiert, erholt sich schon', () => {
    expect(deloadAdvice(plan, stalled, settings(), '2026-12-08')).toBeNull();
    expect(deloadAdvice(plan, stalled, settings(), '2026-12-07')).not.toBeNull();
  });
  it('nach 8 Wochen Training am Stück (mindestens 16 Einheiten)', () => {
    expect(deloadAdvice(plan, weeks(8), settings(), '2026-11-30')).toEqual({ reason: 'weeks', weeks: 8 });
    expect(deloadAdvice(plan, weeks(8), settings(), '2026-11-29')).toBeNull();
  });
  it('1× pro Woche: weniger als 16 Einheiten, kein Vorschlag', () => {
    const weekly = Array.from({ length: 10 }, (_, i) => sess(`x${i}`, addDays('2026-09-21', i * 7), ['a']));
    expect(deloadAdvice(plan, weekly, settings(), '2026-11-30')).toBeNull();
  });
  it('eine leichte Woche oder mehr als 7 Tage Pause starten die 8 Wochen neu', () => {
    const withDeload = [...weeks(8), sess('dl', '2026-10-31', ['a'], [6, 6], { deload: true })];
    expect(deloadAdvice(plan, withDeload, settings(), '2026-11-30')).toBeNull();
    const shifted = weeks(8).map((s, i) => (i >= 8 ? { ...s, date: addDays(s.date, 6) } : s));
    expect(deloadAdvice(plan, shifted, settings(), '2026-12-06')).toBeNull();
    expect(deloadAdvice(plan, weeks(9), settings(), '2026-12-06')).toEqual({ reason: 'weeks', weeks: 8 }); // 62 Tage
  });
});

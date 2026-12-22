import { describe, expect, it } from 'vitest';
import { seedPlanData } from '../data/seed';
import { completeSet, detectChanges, currentPair, moveToEnd, openBlocks, replaceItem, restoreItem, skipItem, startSession, toSession, type ActiveSession } from './active';
import { migratePlan } from './catalog';
import { exerciseMoment, finishImage } from './moments';
import { workoutBlocks } from './program';

const plan = seedPlanData();
const workout = plan.workouts.find((w) => w.id === 'ganzkoerper-a')!;
const pair = workoutBlocks(workout.items).find(([a]) => a.exerciseId === 'bayesian-curl')!;
function start(a = 2, b = 2, light = false) {
  const items = [
    { ...pair[0], sets: a },
    { ...pair[1], sets: b },
    { ...workout.items[0], sets: 1 },
  ];
  return startSession({ ...workout, items }, plan, [], 0, '2026-12-17', { deload: light });
}
function log(s: ActiveSession) {
  return completeSet(s, { kg: 12, reps: 10 }, 120);
}

describe('Supersatz', () => {
  it('zeigt beide Partner bis zur letzten Hälfte und feiert erst nach der letzten Runde', () => {
    let s = start();
    for (const [i, key] of ['k0', 'k1', 'k0', 'k1'].entries()) {
      expect(s.current).toBe(key);
      expect(currentPair(s)).toMatchObject({ round: Math.floor(i / 2) + 1, rounds: 2, second: i % 2 === 1 });
      expect(
        openBlocks(s)
          .flat()
          .map((x) => x.key),
      ).toEqual(['k2']);
      const r = log(s);
      expect(r.restSec).toBe(i % 2 === 0 ? 0 : 120);
      expect(!!exerciseMoment(s, r.session, 100)).toBe(i === 3);
      s = structuredClone(r.session);
    }
    expect(currentPair(s)).toBeNull();
    expect(toSession(log(s).session, 1000).partial).toBe(false);
  });
  it('beendet den gemeinsamen Teil bei unterschiedlichen Satzzahlen und in der leichten Woche', () => {
    const s = start(3, 1);
    expect(currentPair(s)?.rounds).toBe(1);
    expect(currentPair(log(log(s).session).session)).toBeNull();
    expect(currentPair(start(2, 2, true))?.rounds).toBe(1);
  });
  it('zeigt nach Überspringen der zweiten Übung nur die erste an', () => {
    const s = skipItem(log(start()).session, 'k1').session;
    expect(s.current).toBe('k0');
    expect(currentPair(s)).toBeNull();
    expect(toSession(s, 100).partial).toBe(true);
  });
  it('holt einen übersprungenen Partner als einzelne Übung zurück', () => {
    let s = restoreItem(skipItem(start(), 'k0').session, 'k0', plan);
    expect(s.current).toBe('k1');
    expect(currentPair(s)).toBeNull();
    const seen: string[] = [];
    while (s.current) {
      seen.push(s.current);
      s = log(s).session;
    }
    expect(seen.sort()).toEqual(['k0', 'k0', 'k1', 'k1', 'k2']);
    expect(toSession(s, 1000).partial).toBe(false);
  });
  it('setzt nach «Besetzt» mit der richtigen Hälfte fort', () => {
    const moved = moveToEnd(log(start()).session, 'k1', plan);
    expect(openBlocks(moved).map((b) => b.map((x) => x.key))).toEqual([['k0', 'k1']]);
    expect(currentPair(log(moved).session)).toMatchObject({ round: 1, second: true });
  });
  it('behält die Runde und die bereits geloggten Sätze beim Tausch beider Partner', () => {
    const original = start();
    const testWorkout = { ...workout, items: [...pair, workout.items[0]] };
    let s = log(log(original).session).session;
    s = replaceItem(
      s,
      s.current!,
      plan.exercises.find((e) => e.id === 'hammer-curl')!,
      [],
    );
    expect(currentPair(s)).toMatchObject({ round: 2, rounds: 2, second: false });
    s = log(s).session;
    s = replaceItem(
      s,
      s.current!,
      plan.exercises.find((e) => e.id === 'kabel-kickback')!,
      [],
    );
    expect(currentPair(s)).toMatchObject({ round: 2, rounds: 2, second: true });
    expect(detectChanges(s, testWorkout).map((c) => c.kind)).toEqual(['replace', 'replace']);
    expect(toSession(log(s).session, 1000).entries.map((e) => e.sets.length)).toEqual([1, 1, 1, 1]);
  });
});

describe('Bilder', () => {
  it('ordnet jedem Katalogeintrag ein eigenes Motiv zu und behält eigene Bilder und Ausschnitte', () => {
    expect(new Set(plan.exercises.map((x) => x.image)).size).toBe(plan.exercises.length);
    const p = structuredClone(plan);
    p.catalog = 11;
    const x = p.exercises.find((e) => e.id === 'hammer-curl')!;
    x.image = 'custom/eigen.webp';
    x.focus = { x: 4, y: 95 };
    const y = p.exercises.find((e) => e.id === 'latzug-breit')!;
    y.image = 'm_ruecken.webp';
    const updated = migratePlan(p).plan;
    expect(updated.exercises.find((e) => e.id === x.id)).toEqual(x);
    expect(updated.exercises.find((e) => e.id === y.id)?.image).toBe('40_latzug-breit.webp');
    expect(migratePlan(updated).changed).toBe(false);
  });
  it('unterscheidet einen fehlenden letzten Satz von optionalen Übungen', () => {
    let s = start(1, 1);
    s.items[2].sets = 2;
    s = log(log(log(s).session).session).session;
    expect(toSession(s, 2000).partial).toBe(true);
    s.items[2].optional = true;
    expect(toSession(s, 2000).partial).toBe(false);
  });
  it('wechselt die Motive je Kategorie und lässt den aktuellen Abschluss beim Neuladen stehen', () => {
    const s = start(1, 1);
    const partial = toSession(log(s).session, 200);
    const full = { ...toSession(log(log(log(s).session).session).session, 600), id: 'full', short: true };
    const history = [full, partial];
    expect(finishImage(full, history, null)).toBe('31_abschluss.webp');
    expect(finishImage(partial, history, null)).toContain('rest_');
    expect(finishImage(full, history, 'custom/test.webp')).toBe('custom/test.webp');
    for (const [sample, n] of [
      [full, 4],
      [partial, 3],
    ] as const) {
      const past = Array.from({ length: n }, (_, i) => ({ ...sample, id: 'prev' + i }));
      expect(new Set(past.map((_, i) => finishImage(sample, past.slice(0, i), null))).size).toBe(n);
    }
  });
});

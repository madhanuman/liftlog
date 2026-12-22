import { describe, expect, it } from 'vitest';
import { seedPlanData } from '../data/seed';
import type { Session, Gym, PlanItem } from '../types';
import { completeSet, detectChanges, limitRest, moveToEnd, remainingTime, shortLeft, startRest, startSession, toSession } from './active';
import { durationSeconds, isLeg, legsLast, muscleBalance, shortWorkout, SHORT_LIMIT } from './program';
import { gymPlan, gymSessions } from './gym';
import { liveGoal, lastPerformance } from './progression';
import { chapters, milestones } from './story';
import { comparable, recordMatrix } from './insights';
import { challengeReps, sessionRecords } from './records';
import { strengthSeries } from './sessions';
import { stampBaseKg } from './machine';

const plan = seedPlanData();
const [a, b, c] = plan.cycle.map((id) => plan.workouts.find((w) => w.id === id)!);
const leg = (item: Pick<PlanItem, 'exerciseId'>) => isLeg(plan.exercises.find((e) => e.id === item.exerciseId)?.muscle);
const day = '2026-01-02';
const unit = (n: number, workoutId = a.id, kg: number | null = 30): Session => ({
  id: 'test' + n,
  date: '2026-01-' + String(n).padStart(2, '0'),
  workoutId,
  entries: [{ exerciseId: 'latzug', sets: [{ kg, reps: 8 }] }],
});

describe('Komplett und verkürzt', () => {
  it.each(plan.workouts)('$name behält die Hauptübungen und endet in beiden Varianten mit Beinen', (w) => {
    const original = structuredClone(w);
    const short = shortWorkout(w, plan, [], 180);
    expect(w).toEqual(original);
    expect(leg(w.items.at(-1)!)).toBe(true);
    expect(leg(short.items.at(-1)!)).toBe(true);
    expect(short.items.at(-1)?.sets).toBe(1);
    expect(short.items.slice(0, 2)).toEqual(w.items.slice(0, 2));
    expect(short.items).toHaveLength(5);
    expect(short.items[2].supersetWithNext).toBe(true);
    expect(Math.ceil(durationSeconds(short.items, 180) / 60)).toBe(30);
    const s = startSession(short, plan, [], 0, day, { short: true });
    expect(remainingTime(s, 0, 180)).toBe(durationSeconds(short.items, 180));
    expect(detectChanges(s, w)).toEqual([]);
  });

  it('richtet den Zusatzblock nach direkt trainierten Muskeln aus', () => {
    const first = shortWorkout(a, plan, [], 180);
    const recent = { ...unit(1), entries: first.items.slice(2, 4).map((it) => ({ exerciseId: it.exerciseId, sets: [{ kg: 20, reps: 10 }] })) };
    const other = shortWorkout(a, plan, [recent], 180);
    expect(other.items[2].exerciseId).not.toBe(first.items[2].exerciseId);
    expect(muscleBalance(plan, [recent]).reduce((n, x) => n + x.done, 0)).toBe(2);
  });

  it.each(plan.workouts)('$name verkürzt enthält mit Armen am Anfang eine Schulterübung in rund 30 Minuten', (w) => {
    const muscle = (it: PlanItem) => plan.exercises.find((e) => e.id === it.exerciseId)!.muscle;
    const arm = (it: PlanItem) => /bizeps|trizeps/i.test(muscle(it));
    const armsFirst = { ...w, items: [...w.items.filter(arm), ...w.items.filter((it) => !arm(it))] };
    const short = shortWorkout(armsFirst, plan, [], 180);
    const shoulders = short.items.filter((it) => /schulter/i.test(muscle(it)));
    expect(shoulders).toHaveLength(1);
    expect(shoulders[0]).toMatchObject({ sets: 1, supersetWithNext: false });
    expect(short.items.map((it) => it.sets)).toEqual([1, 1, 2, 2, 1, 1]);
    expect(leg(short.items.at(-1)!)).toBe(true);
    expect(durationSeconds(short.items, 180)).toBeLessThanOrEqual(30 * 60);
  });

  it('nimmt die Schulterübung mit den wenigsten Sätzen aus den letzten Einheiten', () => {
    const muscle = (it: PlanItem) => plan.exercises.find((e) => e.id === it.exerciseId)!.muscle;
    const armsFirst = { ...a, items: [...a.items.filter((it) => /bizeps|trizeps/i.test(muscle(it))), ...a.items.filter((it) => !/bizeps|trizeps/i.test(muscle(it)))] };
    const pick = (sessions: Session[]) => shortWorkout(armsFirst, plan, sessions, 180).items.find((it) => /schulter/i.test(muscle(it)))!.exerciseId;
    const first = pick([]);
    expect(pick([{ ...unit(1), entries: [{ exerciseId: first, sets: [{ kg: 5, reps: 10 }] }] }])).not.toBe(first);
  });

  it('berücksichtigt Pausen, Supersätze und leichte Wochen bis zur Obergrenze', () => {
    for (const w of plan.workouts)
      for (const light of [false, true])
        for (const rest of [30, 120, 180, 240, 300, 600, 1800, 3600]) {
          const changed = { ...w, items: w.items.map((it) => ({ ...it, sets: 4, restSec: rest })) };
          const short = shortWorkout(changed, plan, [], rest, light);
          expect(short.items.length).toBeGreaterThan(0);
          expect(durationSeconds(short.items, rest, light)).toBeLessThanOrEqual(SHORT_LIMIT);
        }
  });

  it('löst gemischte Paare und schiebt besetzte Geräte vor die Beine', () => {
    const [first, second] = a.items;
    const w = legsLast({ ...a, items: [{ ...first, supersetWithNext: true }, a.items.at(-1)!, second] }, plan.exercises);
    expect(w.items[0].supersetWithNext).toBe(false);
    const s = startSession(w, plan, [], 0, day);
    const moved = moveToEnd(s, s.current!, plan);
    expect(moved.items.map((x) => x.exerciseId)).toEqual([second.exerciseId, first.exerciseId, a.items.at(-1)?.exerciseId]);
    expect(moved.current).toBe(moved.items[0].key);
  });

  it('sichert bei Wiederaufnahme nur bestätigte Sätze und begrenzt Nachspielzeit', () => {
    const s = startSession(a, plan, [], 0, day, { short: true });
    const logged = completeSet(s, { kg: 15, reps: 10 }, 180).session;
    const end = SHORT_LIMIT * 1000;
    const rest = limitRest(logged, startRest(end - 5000, 180), end - 5000);
    expect(rest.endsAt).toBe(end);
    expect(shortLeft(logged, end + 1)).toBe(0);
    const saved = toSession({ ...logged, rest }, end + 10000);
    expect(saved).toMatchObject({ durationSec: 2700, short: true, partial: true, restMs: 5000, updatedAt: new Date(end + 10000).toISOString() });
    expect(saved.entries).toHaveLength(1);
    expect(toSession({ ...logged, short: false }, end + 10000).durationSec).toBe(2710);
  });
});

describe('Fortschritt und Kapitel', () => {
  it('berechnet die echte Schwelle für einen Gewichtssprung', () => {
    const range = { sets: 2, repMin: 8, repMax: 10 };
    expect(liveGoal([{ kg: 30, reps: 10 }], 30, range, 1.5)).toEqual({ reps: 9, next: 31.5 });
    expect(liveGoal([{ kg: 30, reps: 8 }], 30, range, 1.5)).toBeNull();
    expect(liveGoal([{ kg: 31, reps: 10 }], 30, range, 1.5)).toBeNull();
  });

  it('trennt zwei Gyms und hält Null als Grundgewicht fest', () => {
    const gym: Gym = { id: 'gym', name: 'Studio', machines: { latzug: { stepKg: 0.5, baseKg: 0, ratio: 2 } } };
    const p = gymPlan(plan, gym);
    expect(p.exercises.find((e) => e.id === 'latzug')?.stepKg).toBe(0.5);
    const here = stampBaseKg({ ...unit(2, a.id, 40), gymId: gym.id }, p);
    const list = [unit(1), here];
    expect(here.entries[0].baseKg).toBe(0);
    expect(gymSessions(list, gym)).toEqual([here]);
    expect(gymSessions(list)).toHaveLength(1);
    expect(sessionRecords(list, here)).toEqual([]);
  });

  it('filtert ausgeschlossene Sätze für Empfehlungen, Rekorde und Titelbilder', () => {
    const hidden = unit(2, a.id, 100);
    hidden.entries[0].sets[0].excluded = true;
    const list = [unit(1), hidden];
    expect(lastPerformance(list, 'latzug')?.sessionId).toBe('test1');
    expect(sessionRecords(list, hidden)).toEqual([]);
    expect(milestones(plan, list)[0].value).toBe(1);
  });

  it('trennt Wiederholungen mit Körpergewicht vom Zusatzgewicht', () => {
    const list = [unit(1, a.id, null), unit(2, a.id, 10), { ...unit(3, a.id, 100), deload: true }];
    const body = comparable(list, 'body');
    const added = comparable(list, 'added');
    expect(strengthSeries(body, 'latzug').map((p) => p.value)).toEqual([8]);
    expect(strengthSeries(added, 'latzug', 8, true).map((p) => p.value)).toEqual([10]);
    expect(recordMatrix(added, 'latzug').map((p) => p.kg)).toEqual([10, 10, 0, 0, 0]);
  });

  it('setzt Rekordziele nur für vergleichbare Leistungen innerhalb des Bereichs', () => {
    const first = unit(1, a.id, null);
    const second = unit(2, a.id, 10);
    const list = [first, second];
    expect(sessionRecords(list, second)).toEqual([]);
    expect(challengeReps(list, 'latzug', 10, 6, 10)).toBe(9);
    expect(challengeReps(list, 'latzug', 10, 6, 8)).toBeNull();
    expect(challengeReps(list, 'latzug', 12, 6, 8)).toBe(6);
    expect(challengeReps([second], 'latzug', 0, 6, 10)).toBeNull();
  });

  it('zählt vollständige Zyklen inklusive Kurztraining, unabhängig von freien Einheiten', () => {
    const list = [unit(1, a.id), unit(2, 'frei'), unit(3, b.id), { ...unit(4, c.id), short: true }, unit(5, a.id), unit(6, b.id), unit(7, c.id)];
    expect(chapters(plan, [...list].reverse()).map((group) => group.length)).toEqual([3, 3]);
    expect(milestones(plan, list)[1]).toMatchObject({ value: 2, target: 2 });
  });
});

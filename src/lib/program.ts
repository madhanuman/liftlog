import type { Exercise, Plan, PlanItem, Session, Workout } from '../types';
import { deloadSets } from './progression';
import { sortSessionsDesc } from './sessions';

export const SHORT_LIMIT = 45 * 60;
const TARGET = 30 * 60;
export const isLeg = (muscle = '') =>
  /quadrizeps|quads|hamstring|wade|schienbein|bein(e|beuger|strecker)?$|glute|gesäss|gesäß|adduktor|abduktor|oberschenkel|tibialis|calves|legs/i.test(
    muscle.trim(),
  );

const isShoulder = (muscle = '') => /schulter|delt/i.test(muscle);

/** Stabile Reihenfolge. Gemischte Paare lösen, damit sich auch die Folgesätze der Beine am Schluss befinden. */
export function legsLast(w: Workout, exercises: Exercise[]): Workout {
  const legs = new Set(exercises.filter((e) => isLeg(e.muscle)).map((e) => e.id));
  const sorted = w.items.map((it, i) => ({ it, i, leg: legs.has(it.exerciseId) })).sort((a, b) => Number(a.leg) - Number(b.leg));
  const paired = (j: number) => sorted[j + 1]?.i === sorted[j].i + 1 && sorted[j + 1].leg === sorted[j].leg;
  if (sorted.every((x, i) => x.i === i && (!x.it.supersetWithNext || paired(i)))) return w;
  return { ...w, items: sorted.map(({ it }, j) => (it.supersetWithNext && !paired(j) ? { ...it, supersetWithNext: false } : it)) };
}

export function muscleBalance(plan: Plan, sessions: Session[]) {
  const groups = new Map(plan.exercises.map((e) => [e.id, e.muscle]));
  const totals = new Map<string, { muscle: string; target: number; done: number }>();
  for (const w of plan.workouts) {
    if (!plan.cycle.includes(w.id) || w.optionalInCycle) continue;
    for (const it of w.items) {
      const muscle = groups.get(it.exerciseId);
      if (!muscle || it.optional) continue;
      const row = totals.get(muscle) ?? { muscle, target: 0, done: 0 };
      row.target += it.sets;
      totals.set(muscle, row);
    }
  }
  for (const session of sessions)
    for (const e of session.entries) {
      const row = totals.get(groups.get(e.exerciseId) ?? '');
      if (row) row.done += e.sets.length;
    }
  return [...totals.values()];
}

export function workoutBlocks(items: PlanItem[]) {
  const result: PlanItem[][] = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    result.push(it.supersetWithNext && items[i + 1] ? [it, items[++i]] : [it]);
  }
  return result;
}

/** Zeit bis zum letzten Satz. 45 Sekunden pro Satz, 90 Sekunden je Stationswechsel.
 * Ein Paar wird abwechselnd trainiert. Auch ungleiche Satzzahlen berücksichtigen. */
export function durationSeconds(items: PlanItem[], rest: number, light = false) {
  const groups = workoutBlocks(items);
  let seconds = Math.max(0, groups.length - 1) * 90;
  const count = (it: PlanItem) => (light ? deloadSets(it.sets) : it.sets);
  groups.forEach(([a, b], i) => {
    const n = count(a),
      m = b ? count(b) : 0;
    const restA = a.restSec ?? b?.restSec ?? rest;
    const restB = b?.restSec ?? a.restSec ?? rest;
    seconds += (n + m) * 45 + Math.max(0, n - m) * restA + m * restB;
    if (i === groups.length - 1) seconds -= n > m ? restA : restB;
  });
  return seconds;
}

/** Der vollständige Plan bleibt unangetastet. Zusatzblöcke nach den letzten Trainingstagen rotieren. */
export function shortWorkout(w: Workout, plan: Plan, sessions: Session[], rest: number, light = false): Workout {
  const sorted = legsLast(w, plan.exercises);
  const groups = workoutBlocks(sorted.items);
  const recent = sortSessionsDesc(sessions)
    .filter((s) => s.entries.some((e) => e.sets.length))
    .slice(0, Math.max(1, plan.cycle.length));
  const done = new Map(muscleBalance(plan, recent).map((x) => [x.muscle, x.done / x.target]));
  const muscle = (it: PlanItem) => plan.exercises.find((e) => e.id === it.exerciseId)?.muscle ?? '';
  const score = (group: PlanItem[]) => group.reduce((n, it) => n + (done.get(muscle(it)) ?? 0) + (it.optional ? 1 : 0), 0) / group.length;
  const upper = groups.filter((g) => !g.some((it) => isLeg(muscle(it))));
  const legs = groups.filter((g) => !upper.includes(g));
  const fit = (list: PlanItem[][]) => durationSeconds(list.flat(), rest, light);
  const cap = (group: PlanItem[], max: number) => group.map((it) => ({ ...it, sets: Math.min(max, it.sets) }));
  // Nur Beine im Plan: die Hauptübungen sind dann selbst Beinübungen.
  const pool = upper.length ? upper : legs;
  // Ein Supersatz am Anfang lässt noch Platz für zwei Hauptübungen.
  const priority = pool[0]?.length === 2 ? 3 : 2;
  const chosen = pool.slice(0, priority).map((g) => cap(g, 2));
  const tail = upper.length && legs.length ? [cap(legs[0], 1)] : [];
  const extras = pool.slice(priority).sort((a, b) => score(a) - score(b) || b.length - a.length);
  while (fit([...chosen, ...tail]) > TARGET && chosen.some((g) => g.some((it) => it.sets > 1))) {
    const i = chosen.findLastIndex((g) => g.some((it) => it.sets > 1));
    chosen[i] = cap(chosen[i], 1);
  }
  while (fit([...chosen, ...tail]) > SHORT_LIMIT && chosen.length > 1) chosen.pop();
  if (fit([...chosen, ...tail]) > SHORT_LIMIT) tail.pop();
  for (const block of extras) {
    const next = cap(block, 2);
    if (fit([...chosen, next, ...tail]) <= TARGET) chosen.push(next);
    else if (fit([...chosen, ...tail]) < 24 * 60 && fit([...chosen, cap(block, 1), ...tail]) <= SHORT_LIMIT) chosen.push(cap(block, 1));
  }
  return { ...sorted, items: [...withShoulder(), ...tail].flat() };

  /** Fehlt die Schulter, kommt ein Satz dazu. Dafür fällt zuerst eine Runde im Supersatz weg, damit die Zeit gleich bleibt. */
  function withShoulder() {
    if (chosen.flat().some((it) => isShoulder(muscle(it)))) return chosen;
    const [pick] = pool
      .flatMap((g) => g.map((it, i) => ({ ...it, sets: 1, restSec: it.restSec ?? g[1 - i]?.restSec ?? null, supersetWithNext: false })))
      .filter((it) => isShoulder(muscle(it)))
      .sort((a, b) => score([a]) - score([b]));
    if (!pick) return chosen;
    const next = [...chosen, [pick]];
    const long = (g: PlanItem[]) => g.some((it) => it.sets > 1);
    while (fit([...next, ...tail]) > TARGET && next.some(long)) {
      const pair = next.findLastIndex((g) => g.length === 2 && long(g));
      const i = pair >= 0 ? pair : next.findLastIndex(long);
      next[i] = cap(next[i], 1);
    }
    return fit([...next, ...tail]) <= SHORT_LIMIT ? next : chosen;
  }
}

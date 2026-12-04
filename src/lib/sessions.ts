import type { Entry, Plan, Session, SetLog } from '../types';
import { addDays, daysBetween } from './format';

export function sortSessionsDesc(sessions: Session[]): Session[] {
  return [...sessions].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (b.startedAt ?? 0) - (a.startedAt ?? 0);
  });
}

export function doneEntries(s: Session): Entry[] {
  return s.entries.filter((e) => e.sets.length > 0);
}

export function plannedCount(s: Session, plan?: Plan): number {
  if (s.plannedCount) return s.plannedCount;
  const w = plan?.workouts.find((x) => x.id === s.workoutId);
  return w ? w.items.length : s.entries.length;
}

export function setCount(s: Session): number {
  return s.entries.reduce((n, e) => n + e.sets.length, 0);
}

export function volume(s: Session): number {
  let v = 0;
  for (const e of s.entries) for (const set of e.sets) v += (set.kg ?? 0) * set.reps;
  return Math.round(v);
}

/** Schwerster Satz (bei Gleichstand der mit mehr Wdh.). */
export function topSet(sets: SetLog[]): SetLog | null {
  let best: SetLog | null = null;
  for (const s of sets) {
    if (!best || (s.kg ?? 0) > (best.kg ?? 0) || ((s.kg ?? 0) === (best.kg ?? 0) && s.reps > best.reps)) best = s;
  }
  return best;
}

export interface SeriesPoint {
  sessionId: string;
  date: string;
  kg: number;
  reps: number;
}

/** Topsatz pro Einheit für eine Übung, älteste zuerst. */
export function topSeries(sessions: Session[], exerciseId: string, limit = 8): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  for (const s of sortSessionsDesc(sessions)) {
    const e = s.entries.find((x) => x.exerciseId === exerciseId && x.sets.length);
    if (!e) continue;
    const t = topSet(e.sets)!;
    out.push({ sessionId: s.id, date: s.date, kg: t.kg ?? 0, reps: t.reps });
    if (out.length >= limit) break;
  }
  return out.reverse();
}

/** Geschätztes 1RM (Epley): kg × (1 + Wdh./30). Ohne Gewicht: null. */
export function e1rm(set: SetLog): number | null {
  if (!set.kg) return null;
  return set.kg * (1 + set.reps / 30);
}

export interface StrengthPoint extends SeriesPoint {
  /** geschätztes 1RM; bei reinem Körpergewicht die Wdh. */
  value: number;
}

/**
 * Kraftverlauf pro Einheit (älteste zuerst): bester Satz nach geschätztem 1RM.
 * So zeigt das Diagramm auch Fortschritt, wenn nur die Wdh. steigen (Double Progression).
 * Die leichte Woche fehlt bewusst (bewusst unter dem Limit trainiert).
 */
export function strengthSeries(sessions: Session[], exerciseId: string, limit = 8): StrengthPoint[] {
  const out: StrengthPoint[] = [];
  for (const s of sortSessionsDesc(sessions)) {
    if (s.deload) continue;
    const e = s.entries.find((x) => x.exerciseId === exerciseId && x.sets.length);
    if (!e) continue;
    let best: StrengthPoint | null = null;
    for (const set of e.sets) {
      const v = e1rm(set);
      if (v != null && (!best || v > best.value)) best = { sessionId: s.id, date: s.date, kg: set.kg ?? 0, reps: set.reps, value: v };
    }
    if (!best) {
      const reps = Math.max(...e.sets.map((x) => x.reps));
      best = { sessionId: s.id, date: s.date, kg: 0, reps, value: reps };
    }
    out.push(best);
    if (out.length >= limit) break;
  }
  return out.reverse();
}

/** Montag der Woche (lokal) als YYYY-MM-DD. */
export function weekStart(today: Date): string {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Einheiten mit mindestens einem Satz in der laufenden Woche (ab Montag). */
export function sessionsThisWeek(sessions: Session[], today: Date = new Date()): number {
  const from = weekStart(today);
  return sessions.filter((s) => s.date >= from && doneEntries(s).length > 0).length;
}

export function bestSet(sessions: Session[], exerciseId: string): SetLog | null {
  const all: SetLog[] = [];
  for (const s of sessions) for (const e of s.entries) if (e.exerciseId === exerciseId) all.push(...e.sets);
  return topSet(all);
}

/** Übungen mit Historie, zuletzt trainierte zuerst. */
export function exercisesWithHistory(sessions: Session[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of sortSessionsDesc(sessions)) {
    for (const e of s.entries) {
      if (e.sets.length && !seen.has(e.exerciseId)) {
        seen.add(e.exerciseId);
        out.push(e.exerciseId);
      }
    }
  }
  return out;
}

/** Eine Einheit zählt für den Zyklus, wenn mehr als die Hälfte der Übungen erledigt ist. */
export function countsForCycle(s: Session, plan?: Plan): boolean {
  const total = plannedCount(s, plan);
  return doneEntries(s).length * 2 > total;
}

export function nextWorkoutId(plan: Plan, sessions: Session[], skipAfter?: string | null): string | null {
  const cycle = plan.cycle.filter((id) => plan.workouts.some((w) => w.id === id));
  if (!cycle.length) return plan.workouts[0]?.id ?? null;
  const last = sortSessionsDesc(sessions).find((s) => cycle.includes(s.workoutId) && countsForCycle(s, plan));
  if (!last) return cycle[0];
  const idx = cycle.indexOf(last.workoutId);
  let next = cycle[(idx + 1) % cycle.length];
  const w = plan.workouts.find((x) => x.id === next);
  if (w?.optionalInCycle && skipAfter && skipAfter === last.id && cycle.length > 1) {
    next = cycle[(idx + 2) % cycle.length];
  }
  return next;
}

/** Letzte Einheit, die für den Zyklus zählt (für «Überspringen»). */
export function lastCycleSession(plan: Plan, sessions: Session[]): Session | null {
  return sortSessionsDesc(sessions).find((s) => plan.cycle.includes(s.workoutId) && countsForCycle(s, plan)) ?? null;
}

export interface MuscleSets {
  muscle: string;
  /** direkte Sätze pro Woche (Durchschnitt) */
  perWeek: number;
}

/**
 * Direkte Sätze pro Muskel (Hauptmuskel der Übung) und Woche: Durchschnitt über die letzten `weeks` Wochen bis heute,
 * bei kürzerem Verlauf über die Zeit seit der ersten Einheit (mindestens 1 Woche). Muskeln aus dem Plan erscheinen
 * auch ohne Sätze. Grösste zuerst.
 */
export function weeklySetsByMuscle(plan: Plan, sessions: Session[], today: string, weeks = 4): MuscleSets[] {
  if (!sessions.length) return [];
  const days = weeks * 7;
  const from = addDays(today, -(days - 1));
  const first = sessions.reduce((min, s) => (s.date < min ? s.date : min), sessions[0].date);
  const span = Math.min(days, daysBetween(first, today) + 1);
  const perWeekDivisor = Math.max(1, span / 7);
  const muscleOf = new Map(plan.exercises.map((e) => [e.id, e.muscle]));
  const sums = new Map<string, number>();
  for (const w of plan.workouts) {
    for (const it of w.items) {
      const m = muscleOf.get(it.exerciseId);
      if (m) sums.set(m, 0);
    }
  }
  for (const s of sessions) {
    if (s.date < from || s.date > today) continue;
    for (const e of s.entries) {
      const m = muscleOf.get(e.exerciseId);
      if (m) sums.set(m, (sums.get(m) ?? 0) + e.sets.length);
    }
  }
  return [...sums]
    .map(([muscle, n]) => ({ muscle, perWeek: n / perWeekDivisor }))
    .sort((a, b) => b.perWeek - a.perWeek || a.muscle.localeCompare(b.muscle, 'de'));
}

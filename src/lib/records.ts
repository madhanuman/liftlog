import { currentItem, type ActiveSession } from './active';
import { currentBaseKg, entryBaseKg } from './machine';
import type { Plan, Session, SetLog } from '../types';
import { sortSessionsDesc } from './sessions';

export interface PersonalRecord {
  exerciseId: string;
  /** kg = neues Höchstgewicht, reps = mehr Wdh. bei diesem (oder höherem) Gewicht als je zuvor */
  kind: 'kg' | 'reps';
  kg: number | null;
  reps: number;
  /** vorheriges Höchstgewicht bzw. vorherige beste Wdh. bei diesem Gewicht */
  prev: number;
}

type Maxima = Map<number, number>;

/** Wiederholungsrekorde brauchen vergleichbare Lasten. Körpergewicht separat behandeln. */
function previousBest(history: Maxima, kg: number): number {
  let prev = 0;
  for (const [weight, n] of history) if (kg ? weight >= kg : !weight) prev = Math.max(prev, n);
  return prev;
}

function remember(history: Maxima, set: SetLog) {
  const kg = set.kg ?? 0;
  history.set(kg, Math.max(history.get(kg) ?? 0, set.reps));
}

/** Ein Durchlauf für alle Freischaltungen. Maximal ein Rekord je Übung und Einheit. */
export function recordTimeline(sessions: Session[]) {
  const maxima = new Map<string, Maxima>();
  const result = new Map<string, PersonalRecord[]>();
  for (const s of sortSessionsDesc(sessions).reverse()) {
    if (s.deload) continue;
    const records: PersonalRecord[] = [];
    const exercises = new Map<string, SetLog[]>();
    for (const e of s.entries) {
      const sets = e.sets.filter((x) => !x.excluded && x.reps > 0);
      if (sets.length) exercises.set(e.exerciseId, [...(exercises.get(e.exerciseId) ?? []), ...sets]);
    }
    for (const [id, sets] of exercises) {
      const key = JSON.stringify([s.gymId, id]);
      const history = maxima.get(key) ?? new Map<number, number>();
      const maxKg = Math.max(0, ...history.keys());
      let best: PersonalRecord | null = null;
      for (const set of sets) {
        const kg = set.kg ?? 0;
        const reps = previousBest(history, kg);
        const heavier = kg > maxKg && maxKg > 0;
        if (!heavier && (!reps || set.reps <= reps)) continue;
        if (best && ((best.kg ?? 0) > kg || ((best.kg ?? 0) === kg && best.reps >= set.reps))) continue;
        best = { exerciseId: id, kind: heavier ? 'kg' : 'reps', kg: set.kg, reps: set.reps, prev: heavier ? maxKg : reps };
      }
      if (best) records.push(best);
      for (const set of sets) remember(history, set);
      maxima.set(key, history);
    }
    result.set(s.id, records);
  }
  return result;
}

export function sessionRecords(sessions: Session[], session: Session): PersonalRecord[] {
  return recordTimeline(sessions.some((s) => s.id === session.id) ? sessions : [session, ...sessions]).get(session.id) ?? [];
}

// Beim Loggen zählt auch der bisherige Bestwert aus dieser Einheit.
export function weightRecord(active: ActiveSession, set: SetLog, sessions: Session[], plan: Plan): number | undefined {
  const it = currentItem(active);
  if (!it || active.deload || set.excluded || set.reps < 1 || set.kg == null) return;
  const ex = plan.exercises.find((e) => e.id === it.exerciseId);
  const base = currentBaseKg(ex);
  let best = 0;
  const total = (kg: number, baseKg: number) => Math.round((kg + baseKg) * 100) / 100;
  const compare = (sets: SetLog[], load: number) => {
    for (const x of sets) if (!x.excluded && x.reps > 0 && x.kg != null) best = Math.max(best, total(x.kg, load));
  };
  for (const s of sessions) {
    if (s.gymId !== active.gymId || s.deload) continue;
    for (const e of s.entries) if (e.exerciseId === it.exerciseId) compare(e.sets, entryBaseKg(e, ex));
  }
  if (!best) return;
  for (const item of active.items) if (item.exerciseId === it.exerciseId) compare(item.logged, base);
  const kg = total(set.kg, base);
  if (kg > best) return kg;
}

/** Ein freiwilliges Rekordziel innerhalb des geplanten Bereichs, ohne Extragewicht. */
export function challengeReps(totals: Session[], id: string, kg: number, min: number, max: number) {
  const history: Maxima = new Map();
  for (const s of totals)
    if (!s.deload)
      for (const e of s.entries)
        if (e.exerciseId === id) {
          for (const set of e.sets) if (!set.excluded && set.reps > 0) remember(history, set);
        }
  const prev = previousBest(history, kg);
  if (prev > 0 && prev < max) return Math.max(min, prev + 1);
  if (kg > 0 && !prev && Math.max(0, ...history.keys()) > 0) return min;
  return null;
}

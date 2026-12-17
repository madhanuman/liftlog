import type { Session, SetLog } from '../types';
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

import type { Session } from '../types';
import { sortSessionsDesc, topSet } from './sessions';

export interface PersonalRecord {
  exerciseId: string;
  /** kg = neues Höchstgewicht, reps = mehr Wdh. bei diesem (oder höherem) Gewicht als je zuvor */
  kind: 'kg' | 'reps';
  kg: number | null;
  reps: number;
  /** vorheriges Höchstgewicht bzw. vorherige beste Wdh. bei diesem Gewicht */
  prev: number;
}

/** Rekorde einer Einheit gegenüber allen früheren. Beim ersten Mal einer Übung gibt es keinen Rekord. */
export function sessionRecords(sessions: Session[], session: Session): PersonalRecord[] {
  const sorted = sortSessionsDesc(sessions);
  const idx = sorted.findIndex((s) => s.id === session.id);
  const earlier = idx < 0 ? sorted : sorted.slice(idx + 1);
  const out: PersonalRecord[] = [];
  for (const e of session.entries) {
    if (!e.sets.length) continue;
    const prior = earlier.flatMap((s) => s.entries.filter((x) => x.exerciseId === e.exerciseId).flatMap((x) => x.sets));
    if (!prior.length) continue;
    const maxKg = Math.max(...prior.map((p) => p.kg ?? 0));
    const top = topSet(e.sets)!;
    if ((top.kg ?? 0) > maxKg) {
      out.push({ exerciseId: e.exerciseId, kind: 'kg', kg: top.kg, reps: top.reps, prev: maxKg });
      continue;
    }
    let best: PersonalRecord | null = null;
    for (const set of e.sets) {
      const kg = set.kg ?? 0;
      const prevReps = Math.max(0, ...prior.filter((p) => (p.kg ?? 0) >= kg).map((p) => p.reps));
      if (set.reps <= prevReps) continue;
      const cand: PersonalRecord = { exerciseId: e.exerciseId, kind: 'reps', kg: set.kg, reps: set.reps, prev: prevReps };
      if (!best || kg > (best.kg ?? 0) || (kg === (best.kg ?? 0) && cand.reps - cand.prev > best.reps - best.prev)) best = cand;
    }
    if (best) out.push(best);
  }
  return out;
}

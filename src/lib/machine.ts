import type { Entry, Exercise, Plan, Session } from '../types';

type BaseRef = Pick<Exercise, 'baseKg'> & Partial<Pick<Exercise, 'bodyweight'>>;

/**
 * Grundgewicht eines Eintrags: das beim Speichern festgehaltene, bei älteren Einträgen das aktuelle der Übung.
 * Bei Körpergewicht ist kg nur das Zusatzgewicht, dort gibt es kein Grundgewicht.
 */
export function entryBaseKg(entry: Pick<Entry, 'baseKg'>, exercise: BaseRef | undefined): number {
  if (exercise?.bodyweight) return 0;
  return entry.baseKg ?? exercise?.baseKg ?? 0;
}

/** Grundgewicht der Übung jetzt (Körpergewicht: keins). */
export function currentBaseKg(exercise: Partial<BaseRef> | undefined): number {
  return exercise?.bodyweight ? 0 : (exercise?.baseKg ?? 0);
}

const round = (kg: number) => Math.round(kg * 100) / 100;

/** Einheiten mit Gesamtgewicht (Scheiben + Grundgewicht) für Statistik, Rekorde und Volumen. Ohne Grundgewicht unverändert. */
export function withTotals(sessions: Session[], plan: Pick<Plan, 'exercises'>): Session[] {
  const byId = new Map(plan.exercises.map((e) => [e.id, e]));
  return sessions.map((s) => {
    let changed = false;
    const entries = s.entries.map((e) => {
      const base = entryBaseKg(e, byId.get(e.exerciseId));
      if (!base || !e.sets.length) return e;
      changed = true;
      return { ...e, sets: e.sets.map((x) => (x.kg == null ? x : { ...x, kg: round(x.kg + base) })) };
    });
    return changed ? { ...s, entries } : s;
  });
}

/** Beim Speichern: Grundgewicht der Maschine festhalten, damit ein späterer Maschinenwechsel den Verlauf nicht verschiebt. */
export function stampBaseKg(session: Session, plan: Pick<Plan, 'exercises'>): Session {
  const byId = new Map(plan.exercises.map((e) => [e.id, e]));
  let changed = false;
  const entries = session.entries.map((e) => {
    const ex = byId.get(e.exerciseId);
    if (!ex || ex.bodyweight || (ex.baseKg == null && !session.gymId) || !e.sets.length) return e;
    changed = true;
    return { ...e, baseKg: ex.baseKg ?? 0 };
  });
  return changed ? { ...session, entries } : session;
}

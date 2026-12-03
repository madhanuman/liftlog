import type { Exercise, Plan, Session, Workout } from '../types';
import { fallbackExercise } from './active';
import { lastPerformance, recommend, summarize, type Recommendation, type TrendSummary } from './progression';

export function exById(plan: Plan, id: string): Exercise {
  return plan.exercises.find((e) => e.id === id) ?? fallbackExercise(id);
}

/** Geschätzte Dauer: 45 s pro Satz + Pausen + 90 s Wechsel pro Übung, auf 5 Min gerundet. */
export function estimateMinutes(w: Workout, defaultRest: number): number {
  let sec = 0;
  w.items.forEach((it, i) => {
    const pairedNext = it.supersetWithNext && i + 1 < w.items.length;
    const rest = pairedNext ? 0 : it.restSec ?? defaultRest;
    sec += it.sets * (45 + rest) + 90;
  });
  return Math.max(5, Math.round(sec / 60 / 5) * 5);
}

export function workoutRecs(plan: Plan, w: Workout, sessions: Session[]): Recommendation[] {
  return w.items.map((it) => recommend(it, exById(plan, it.exerciseId), lastPerformance(sessions, it.exerciseId)));
}

export function workoutSummary(plan: Plan, w: Workout, sessions: Session[]): TrendSummary {
  return summarize(workoutRecs(plan, w, sessions).map((r) => r.trend));
}

export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'x'
  );
}

export function uniqueId(base: string, taken: string[]): string {
  let id = slugify(base);
  let n = 2;
  while (taken.includes(id)) id = `${slugify(base)}-${n++}`;
  return id;
}

import type { Exercise, Focus, Plan, Session, Workout } from '../types';
import { fallbackExercise } from './active';
import { LEGACY_WORKOUT_IMAGES } from './catalog';
import { deloadSets, recommendFor, summarize, type Recommendation, type TrendSummary } from './progression';

export function exById(plan: Plan, id: string): Exercise {
  return plan.exercises.find((e) => e.id === id) ?? fallbackExercise(id);
}

/** Bild und Ausschnitt einer Einheit; frühere Einheiten (Torso/Limbs) behalten im Verlauf ihr Bild. */
export function workoutLook(plan: Plan, workoutId: string): { image: string | null; focus: Focus | null } {
  const w = plan.workouts.find((x) => x.id === workoutId);
  if (w) return { image: w.image, focus: w.focus ?? null };
  return { image: Object.hasOwn(LEGACY_WORKOUT_IMAGES, workoutId) ? LEGACY_WORKOUT_IMAGES[workoutId] : null, focus: null };
}

/** Geschätzte Dauer: 45 s pro Satz + Pausen + 90 s Wechsel pro Übung, auf 5 Min gerundet. `deload` = halbe Sätze. */
export function estimateMinutes(w: Workout, defaultRest: number, deload = false): number {
  let sec = 0;
  w.items.forEach((it, i) => {
    const pairedNext = it.supersetWithNext && i + 1 < w.items.length;
    const rest = pairedNext ? 0 : it.restSec ?? defaultRest;
    sec += (deload ? deloadSets(it.sets) : it.sets) * (45 + rest) + 90;
  });
  return Math.max(5, Math.round(sec / 60 / 5) * 5);
}

/** `today` (YYYY-MM-DD) berücksichtigt den Wiedereinstieg nach langer Pause. */
export function workoutRecs(plan: Plan, w: Workout, sessions: Session[], today?: string): Recommendation[] {
  return w.items.map((it) => recommendFor(it, exById(plan, it.exerciseId), sessions, { today }));
}

export interface WorkoutSummary extends TrendSummary {
  /** Übungen, die nach langer Pause leichter starten */
  comeback: number;
}

export function workoutSummary(plan: Plan, w: Workout, sessions: Session[], today?: string): WorkoutSummary {
  const recs = workoutRecs(plan, w, sessions, today);
  return { ...summarize(recs.map((r) => r.trend)), comeback: recs.filter((r) => r.reason === 'comeback').length };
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

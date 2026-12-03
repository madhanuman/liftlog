import type { Exercise, PlanItem, Session, SetLog } from '../types';
import { sortSessionsDesc } from './sessions';

export type Trend = 'up' | 'hold' | 'down' | 'new';

export interface LastPerformance {
  date: string;
  sessionId: string;
  sets: SetLog[];
}

export interface Recommendation {
  trend: Trend;
  /** empfohlenes Gewicht; null = Körpergewicht ohne Zusatz */
  kg: number | null;
  /** Ziel-Wdh. pro Satz, Länge = item.sets */
  targets: number[];
  last: LastPerformance | null;
  lastKg: number | null;
}

type Range = Pick<PlanItem, 'sets' | 'repMin' | 'repMax'>;

export function roundKg(kg: number): number {
  return Math.round(kg * 100) / 100;
}

/** Bewertung der letzten Einheit (Formel aus dem Sheet). */
export function evaluate(sets: SetLog[], item: Range): 'up' | 'hold' | 'down' | null {
  if (!sets.length) return null;
  const m = Math.min(...sets.map((s) => s.reps));
  const k = sets.length;
  if (m < item.repMin) return 'down';
  if (k >= item.sets && m >= item.repMax) return 'up';
  return 'hold';
}

/** Arbeitsgewicht einer Einheit = schwerster Satz. */
export function workingKg(sets: SetLog[]): number | null {
  const kgs = sets.map((s) => s.kg).filter((k): k is number => k != null);
  return kgs.length ? Math.max(...kgs) : null;
}

export function lastPerformance(sessions: Session[], exerciseId: string, excludeSessionId?: string): LastPerformance | null {
  for (const s of sortSessionsDesc(sessions)) {
    if (s.id === excludeSessionId) continue;
    const e = s.entries.find((en) => en.exerciseId === exerciseId && en.sets.length > 0);
    if (e) return { date: s.date, sessionId: s.id, sets: e.sets };
  }
  return null;
}

export function recommend(item: PlanItem, exercise: Pick<Exercise, 'stepKg' | 'bodyweight'>, last: LastPerformance | null): Recommendation {
  const n = Math.max(1, item.sets);
  const fill = (r: number) => Array.from({ length: n }, () => r);
  if (!last || !last.sets.length) {
    const kg = exercise.bodyweight ? (item.startKg && item.startKg > 0 ? item.startKg : null) : (item.startKg ?? 0);
    return { trend: 'new', kg, targets: fill(item.repMin), last: null, lastKg: null };
  }
  const lastKg = workingKg(last.sets);
  const trend = evaluate(last.sets, item)!;
  const step = exercise.stepKg;
  if (trend === 'up') {
    return { trend, kg: roundKg((lastKg ?? 0) + step), targets: fill(item.repMin), last, lastKg };
  }
  if (trend === 'down') {
    let kg: number | null = lastKg == null ? null : roundKg(Math.max(0, lastKg - step));
    if (exercise.bodyweight && !kg) kg = null;
    if (!exercise.bodyweight && kg == null) kg = 0;
    return { trend, kg, targets: fill(item.repMin), last, lastKg };
  }
  const lastReps = last.sets.map((s) => s.reps);
  const targets = Array.from({ length: n }, (_, i) => {
    const base = lastReps[i] ?? lastReps[lastReps.length - 1];
    return Math.min(item.repMax, Math.max(item.repMin, base + 1));
  });
  return { trend, kg: exercise.bodyweight && !lastKg ? null : lastKg, targets, last, lastKg };
}

export interface TrendSummary {
  up: number;
  down: number;
  hold: number;
  fresh: number;
}

export function summarize(trends: Trend[]): TrendSummary {
  const s: TrendSummary = { up: 0, down: 0, hold: 0, fresh: 0 };
  for (const t of trends) {
    if (t === 'up') s.up++;
    else if (t === 'down') s.down++;
    else if (t === 'hold') s.hold++;
    else s.fresh++;
  }
  return s;
}

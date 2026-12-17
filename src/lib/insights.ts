import type { Plan, Session } from '../types';
import { addDays } from './format';
import { strengthSeries } from './sessions';
import { recommendFor } from './progression';

export function comparable(sessions: Session[], mode: 'body' | 'added' | 'load') {
  return sessions
    .filter((s) => !s.deload)
    .map((s) => ({
      ...s,
      entries: s.entries.map((e) => ({ ...e, sets: e.sets.filter((x) => !x.excluded && x.reps > 0 && (mode === 'body' ? !x.kg : !!x.kg)) })),
    }));
}

export function recordMatrix(sessions: Session[], id: string) {
  const sets = sessions.flatMap((s) => s.entries.filter((e) => e.exerciseId === id).flatMap((e) => e.sets));
  return [5, 8, 10, 12, 15].map((min) => ({ min, kg: Math.max(0, ...sets.filter((x) => x.reps >= min).map((x) => x.kg ?? 0)) }));
}

export function highlights(plan: Plan, history: Session[], totals: Session[], today: string) {
  const since = addDays(today, -55);
  const recent = comparable(
    totals.filter((s) => s.date >= since && s.date <= today),
    'load',
  );
  const progress = plan.exercises
    .filter((ex) => !ex.bodyweight)
    .map((ex) => {
      const series = strengthSeries(recent, ex.id, Infinity);
      const pct = series.length >= 2 ? Math.round(100 * (series.at(-1)!.value / series[0].value - 1)) : 0;
      return { ex, pct };
    })
    .sort((a, b) => b.pct - a.pct)
    .find((x) => x.pct > 0);
  const items = plan.workouts.flatMap((w) => w.items);
  const stalled = plan.exercises.filter((ex) => {
    const item = items.find((x) => x.exerciseId === ex.id);
    return item && recommendFor(item, ex, history, { today }).stalled > 0;
  });
  return { progress, stalled };
}

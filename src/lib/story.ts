import type { Plan, Session } from '../types';
import { sortSessionsDesc, doneEntries, setCount } from './sessions';
import { withTotals } from './machine';
import { recordTimeline } from './records';

export function chapters(plan: Plan, sessions: Session[]) {
  const cycle = plan.cycle.filter((id) => plan.workouts.some((w) => w.id === id && !w.optionalInCycle));
  const result: Session[][] = [];
  let chapter: Session[] = [];
  if (!cycle.length) return result;
  for (const session of sortSessionsDesc(sessions).reverse()) {
    if (!cycle.includes(session.workoutId) || !doneEntries(session).length) continue;
    if (session.workoutId === cycle[0]) chapter = [];
    if (session.workoutId !== cycle[chapter.length]) continue;
    chapter.push(session);
    if (chapter.length === cycle.length) {
      result.push(chapter);
      chapter = [];
    }
  }
  return result;
}

export const ART = ['reward_01.webp', 'reward_02.webp', 'reward_03.webp'];

export function milestones(plan: Plan, sessions: Session[]) {
  const training = sessions
    .filter((s) => !s.deload)
    .map((s) => ({
      ...s,
      entries: s.entries.map((e) => ({ ...e, sets: e.sets.filter((x) => !x.excluded && x.reps > 0) })),
    }))
    .filter((s) => doneEntries(s).length);
  const sets = training.reduce((n, s) => n + setCount(s), 0);
  const records = [...recordTimeline(withTotals(training, plan)).values()].reduce((n, row) => n + row.length, 0);
  return [
    { file: ART[0], title: 'Goku · Super Saiyajin', unit: 'Arbeitssätze', value: sets, target: 30 },
    { file: ART[1], title: 'Trunks · Ultra', unit: 'Zyklen', value: chapters(plan, training).length, target: 2 },
    { file: ART[2], title: 'Vegeta · Blue', unit: 'Rekorde', value: records, target: 10 },
  ];
}

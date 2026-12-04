import seedPlan from '../../docs/seed/plan.json';
import seedHistory from '../../docs/seed/history.json';
import type { Plan, Session } from '../types';
import { migratePlan } from '../lib/catalog';

/** Kurznamen für kleine Flächen (Pause, Verlauf). */
const SHORT: Record<string, string> = {
  'iso-lateral-druecken': 'Iso-Lateral',
  latzug: 'Latzug',
  'schraege-brustpresse': 'Schräge Presse',
  'brustgestuetztes-rudern': 'Rudern',
  'kabel-seitheben': 'Seitheben',
  'reverse-pec-deck': 'Reverse Pec',
  'bayesian-curl': 'Bayesian Curl',
  'overhead-trizeps': 'Overhead Trizeps',
  'preacher-curl': 'Preacher Curl',
  'trizeps-pushdown': 'Pushdown',
  beinpresse: 'Beinpresse',
  'sitzender-beinbeuger': 'Beinbeuger',
  'tibialis-raises': 'Tibialis',
  'kabel-crunch': 'Crunch',
  'flachbank-kurzhantel': 'Flachbank KH',
  'einarmiger-latzug': 'Einarmiger Latzug',
  'schulterdruecken-maschine': 'Schulterdrücken',
  'kabelrudern-breit': 'Kabelrudern breit',
  'pec-deck': 'Pec Deck',
  seitheben: 'Seitheben M/KH',
  hackenschmidt: 'Hackenschmidt',
  beinstrecker: 'Beinstrecker',
  wadenheben: 'Wadenheben',
  'kabel-curl': 'Kabel-Curl',
  'haengendes-beinheben': 'Beinheben',
};

export function seedPlanData(): Plan {
  const p = structuredClone(seedPlan) as unknown as Plan;
  p.exercises = p.exercises.map((e) => ({ ...e, short: e.short ?? SHORT[e.id] }));
  const { plan } = migratePlan(p);
  plan.updatedAt = new Date().toISOString();
  return plan;
}

/** Erste echte Einheiten. Name und Planwerte kommen aus dem Plan, für frühere Einheiten (Torso/Limbs) aus dem Seed. */
export function seedSessions(plan: Plan): Session[] {
  const list = (seedHistory as { sessions: Session[] }).sessions;
  const original = (seedPlan as unknown as Plan).workouts;
  return list.map((s, i) => {
    const w = plan.workouts.find((x) => x.id === s.workoutId) ?? original.find((x) => x.id === s.workoutId);
    return {
      ...structuredClone(s),
      id: `seed-${s.date}-${s.workoutId}-${i}`,
      workoutName: w?.name ?? s.workoutId,
      plannedCount: w?.items.length,
      startedAt: null,
      durationSec: null,
      entries: s.entries.map((e) => {
        const it = w?.items.find((x) => x.exerciseId === e.exerciseId);
        return { ...e, plannedSets: it?.sets, repMin: it?.repMin, repMax: it?.repMax };
      }),
    };
  });
}

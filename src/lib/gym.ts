import type { Gym, Plan, Session, Settings } from '../types';

/** Kein Umbau des gespeicherten Plans. Ein Profil enthält nur lokale Maschinenabweichungen. */
export function gymFor(settings: Settings) {
  return settings.gyms?.find((g) => g.id === settings.gymId);
}

export function gymPlan(plan: Plan, gym?: Gym): Plan {
  if (!gym) return plan;
  return {
    ...plan,
    exercises: plan.exercises.map((ex) => {
      const machine = gym.machines[ex.id];
      if (!machine) return ex;
      return { ...ex, stepKg: machine.stepKg, baseKg: ex.bodyweight ? undefined : machine.baseKg };
    }),
  };
}

export function gymSessions(sessions: Session[], gym?: Gym) {
  return sessions.filter((s) => s.gymId === gym?.id);
}

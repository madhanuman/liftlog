import { useMemo } from 'react';
import { gymFor, gymPlan, gymSessions } from '../lib/gym';
import { useApp } from './store';

export function useGym() {
  const app = useApp();
  const gym = gymFor(app.settings);
  const plan = useMemo(() => gymPlan(app.plan, gym), [app.plan, gym]);
  const history = useMemo(() => gymSessions(app.sessions, gym), [app.sessions, gym]);
  return { ...app, plan, basePlan: app.plan, gym, history };
}

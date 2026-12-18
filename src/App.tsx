import { dayPhase } from './lib/greeting';
import { useEffect, useState, type ReactNode } from 'react';
import { go, useRoute } from './state/router';
import { shortLeft } from './lib/active';
import { confirmFinish, discardWorkout, finishWorkout, getState, restEnd, useApp } from './state/store';
import { endSound, warnSound } from './lib/sound';
import { Home } from './screens/Home';
import { Training } from './screens/Training';
import { Pause } from './screens/Pause';
import { Finish } from './screens/Finish';
import { Setup } from './screens/Setup';
import { SwipeTabs } from './components/SwipeTabs';
import { UpdateBanner } from './components/UpdateBanner';
import { History } from './screens/History';
import { SessionDetail } from './screens/SessionDetail';
import { Settings } from './screens/Settings';
import { Replace } from './screens/Replace';
import { Order } from './screens/Order';
import { ExerciseEdit, PlanList, WorkoutEdit } from './screens/PlanEditor';

/** Läuft global: Ton 10 s vor Ende und am Ende der Pause, Rücksprung ins Training. */
function RestWatcher() {
  useEffect(() => {
    let expiring = false;
    let warnedFor: number | null = null;
    const t = setInterval(() => {
      const { active, settings } = getState();
      const r = active?.rest;
      if (active?.short && shortLeft(active, Date.now()) === 0) {
        if (!expiring) {
          expiring = true;
          const logged = active.items.some(it => it.logged.length);
          void (logged ? finishWorkout() : discardWorkout())
            .then(() => go(logged ? 'abschluss' : '', true))
            .finally(() => { expiring = false; });
        }
        return;
      }
      if (!r || r.pausedLeftMs != null) return;
      const left = r.endsAt - Date.now();
      if (left > 10_500 && warnedFor === r.startedAt) warnedFor = null;
      if (left <= 10_000 && left > 0 && warnedFor !== r.startedAt && r.durationSec > 15) {
        warnedFor = r.startedAt;
        if (settings.sound) warnSound();
      }
      if (left <= 0) {
        if (settings.sound && left > -3000) endSound();
        void restEnd();
        if (window.location.hash === '#/pause') go('training', true);
      }
    }, 250);
    return () => clearInterval(t);
  }, []);
  return null;
}

export function App() {
  const app = useApp();
  const route = useRoute();
  const [r0] = route;
  const [phase, setPhase] = useState<ReturnType<typeof dayPhase>>(() => dayPhase(new Date().getHours()));
  useEffect(() => {
    const update = () => setPhase(dayPhase(new Date().getHours()));
    const timer = setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.phase = phase;
  }, [phase]);

  // Abschluss verlassen ohne «Fertig»: Auswahl so übernehmen (Standard: Nur heute)
  useEffect(() => {
    if (getState().finish && r0 !== 'abschluss') void confirmFinish();
  }, [r0]);

  if (!app.ready) return <div className="screen grad" />;
  if (!app.setupDone) return <Setup />;
  // Der Abschluss wird noch vor dem Routenwechsel gespeichert. In dieser Zeit darf
  // z.B. die Pausenansicht keinen konkurrierenden Rücksprung ins Training auslösen.
  if (app.finish && !app.active && ['training', 'pause', 'ersetzen', 'reihenfolge'].includes(r0)) return <Finish />;

  let screen: ReactNode;
  let tab = -1;
  switch (r0) {
    case 'training':
      screen = <Training />;
      break;
    case 'pause':
      screen = <Pause />;
      break;
    case 'abschluss':
      screen = <Finish />;
      break;
    case 'ersetzen':
      screen = <Replace />;
      break;
    case 'reihenfolge':
      screen = <Order />;
      break;
    case 'verlauf':
      screen = route[1] ? <SessionDetail key={route[1]} id={route[1]} /> : <History />;
      if (!route[1]) tab = 1;
      break;
    case 'einstellungen':
      screen = <Settings />;
      tab = 2;
      break;
    case 'plan':
      if (route[1] === 'einheit' && route[2]) screen = <WorkoutEdit key={route[2]} id={route[2]} />;
      else if (route[1] === 'uebung' && route[2]) screen = <ExerciseEdit key={route[2]} id={route[2]} />;
      else screen = <PlanList />;
      break;
    default:
      screen = <Home key={r0} phase={phase} />;
      tab = 0;
  }
  return (
    <>
      {tab >= 0 ? <SwipeTabs index={tab}>{screen}</SwipeTabs> : screen}
      <RestWatcher />
      <UpdateBanner />
    </>
  );
}

/**
 * Mitteilung bei Pausenende: was geschickt wird und wann geplant oder abgesagt wird.
 * Ohne Browser-APIs, damit es testbar ist; die Übertragung macht lib/push.ts.
 */
import { currentItem, type ActiveSession } from './active';
import { exById } from './planUtil';
import { fmtKg, shortName } from './format';
import type { Plan } from '../types';

export interface PushMessage {
  at: number;
  title: string;
  body: string;
  tag: string;
}

/** Erste Mitteilung knapp nach Pausenende: Ist die App offen, sagt sie vorher ab und piepst selbst. */
export const PUSH_GRACE_MS = 3000;
/** Zweite Erinnerung, falls du nicht zurück bist */
export const REMINDER_MS = 60_000;

function nextSetText(active: ActiveSession, plan: Plan): string {
  const it = currentItem(active);
  if (!it) return active.workoutName;
  const n = it.logged.length;
  const target = it.targets[n] ?? it.targets[it.targets.length - 1];
  const kg = n ? it.logged[n - 1].kg : (target?.kg ?? null);
  const what = target ? ` · ${kg != null ? `${fmtKg(kg)} kg × ${target.reps}` : `${target.reps} Wdh.`}` : '';
  return `${shortName(exById(plan, it.exerciseId))}, Satz ${n + 1} von ${it.sets}${what}`;
}

/** Mitteilungen für die laufende Pause, null ohne laufende Pause */
export function restMessages(active: ActiveSession, plan: Plan): PushMessage[] | null {
  const r = active.rest;
  if (!r || r.pausedLeftMs != null) return null;
  const body = nextSetText(active, plan);
  return [
    { at: r.endsAt + PUSH_GRACE_MS, title: 'Pause vorbei', body, tag: 'pause-ende' },
    { at: r.endsAt + REMINDER_MS, title: 'Pause 1 Min überzogen', body, tag: 'pause-erinnerung' },
  ];
}

export interface RestPushDeps {
  schedule(messages: PushMessage[]): Promise<unknown>;
  cancel(): Promise<unknown>;
  visible(): boolean;
  enabled(): boolean;
  now(): number;
}

/**
 * Bei jeder Änderung (Store, Sichtbarkeit) aufrufen.
 * Läuft eine Pause: einmal planen (neu, wenn sich das Ende verschiebt).
 * Keine laufende Pause und App sichtbar: Offenes absagen. Im Hintergrund nie absagen,
 * sonst ginge die Mitteilung verloren, wenn iOS die App kurz vor Pausenende noch laufen lässt.
 */
export function createRestPushSync(d: RestPushDeps): (active: ActiveSession | null, plan: Plan) => void {
  let plannedEnd: number | null = null;
  /** null = unbekannt (frisch gestartet, vom letzten Mal kann noch etwas offen sein) */
  let pending: boolean | null = null;
  const cancel = () => {
    pending = false;
    plannedEnd = null;
    void d.cancel();
  };
  return (active, plan) => {
    if (!d.enabled()) {
      if (pending) cancel();
      else pending = false;
      return;
    }
    const r = active?.rest;
    if (active && r && r.pausedLeftMs == null && r.endsAt > d.now()) {
      if (plannedEnd === r.endsAt) return;
      const messages = restMessages(active, plan);
      if (!messages) return;
      plannedEnd = r.endsAt;
      pending = true;
      void d.schedule(messages);
      return;
    }
    if (pending !== false && d.visible()) cancel();
  };
}

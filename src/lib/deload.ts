import type { Plan, Session, Settings } from '../types';
import { addDays, daysBetween } from './format';
import { BREAK_DAYS, isBreak, recommendFor } from './progression';
import { sortSessionsDesc } from './sessions';

/** Eine leichte Woche dauert so viele Tage (inkl. Starttag). */
export const DELOAD_DAYS = 7;
/** «Später»: so lange nicht mehr vorschlagen. */
export const DELOAD_SNOOZE_DAYS = 7;
/** Ab so vielen Übungen im Stillstand eine leichte Woche vorschlagen … */
export const DELOAD_STALLED = 3;
/** … oder nach so vielen Wochen Training am Stück … */
export const DELOAD_WEEKS = 8;
/** … mit mindestens so vielen Einheiten (sonst ist es nicht hart genug, um eine Pause zu brauchen). */
export const DELOAD_MIN_SESSIONS = 16;

export type DeloadAdvice = { reason: 'stall'; exerciseIds: string[] } | { reason: 'weeks'; weeks: number };

type DeloadSettings = Pick<Settings, 'deloadUntil' | 'deloadSnoozeUntil'>;

export function deloadActive(settings: DeloadSettings, today: string): boolean {
  return !!settings.deloadUntil && today <= settings.deloadUntil;
}

export function startDeloadPatch(today: string): DeloadSettings {
  return { deloadUntil: addDays(today, DELOAD_DAYS - 1), deloadSnoozeUntil: null };
}

export function snoozeDeloadPatch(today: string): DeloadSettings {
  return { deloadSnoozeUntil: addDays(today, DELOAD_SNOOZE_DAYS) };
}

/** Beenden: falls noch keine leichte Einheit gemacht wurde, nicht gleich wieder vorschlagen. */
export function endDeloadPatch(today: string): DeloadSettings {
  return { deloadUntil: null, deloadSnoozeUntil: addDays(today, DELOAD_SNOOZE_DAYS) };
}

/** Normale Einheiten seit der letzten Erholung (leichte Woche oder mehr als BREAK_DAYS Tage Pause), neueste zuerst. */
function trainingBlock(sessions: Session[]): Session[] {
  const out: Session[] = [];
  let newer: Session | null = null;
  for (const s of sortSessionsDesc(sessions)) {
    if (newer && isBreak(s, newer)) break;
    newer = s;
    if (!s.deload) out.push(s);
  }
  return out;
}

/**
 * Braucht es eine leichte Woche? Ja, wenn mindestens DELOAD_STALLED Übungen aus dem Plan stillstehen
 * oder seit DELOAD_WEEKS Wochen ohne Erholung trainiert wird. Nicht während der leichten Woche,
 * nach «Später» und nicht, wenn gerade eine Pause läuft.
 */
export function deloadAdvice(plan: Plan, sessions: Session[], settings: DeloadSettings, today: string): DeloadAdvice | null {
  if (deloadActive(settings, today)) return null;
  if (settings.deloadSnoozeUntil && today < settings.deloadSnoozeUntil) return null;
  const last = sortSessionsDesc(sessions)[0];
  if (!last || daysBetween(last.date, today) > BREAK_DAYS) return null;

  const stalled: string[] = [];
  for (const w of plan.workouts) {
    for (const it of w.items) {
      if (stalled.includes(it.exerciseId)) continue;
      const ex = plan.exercises.find((e) => e.id === it.exerciseId);
      if (ex && recommendFor(it, ex, sessions, { today }).stalled > 0) stalled.push(it.exerciseId);
    }
  }
  if (stalled.length >= DELOAD_STALLED) return { reason: 'stall', exerciseIds: stalled };

  const block = trainingBlock(sessions);
  if (block.length < DELOAD_MIN_SESSIONS) return null;
  const days = daysBetween(block[block.length - 1].date, today);
  return days >= DELOAD_WEEKS * 7 ? { reason: 'weeks', weeks: Math.floor(days / 7) } : null;
}

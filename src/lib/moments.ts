import type { Session } from '../types';
import { currentIndex, currentPair, type ActiveSession } from './active';

const exercises = ['done_01_lee.webp', 'done_02_yuji.webp', 'done_03_gojo.webp'];
const wins = ['31_abschluss.webp', 'finish_01_todo.webp', 'finish_02_naruto.webp', 'finish_03_zoro.webp'];
const early = ['rest_01_saitama.webp', 'rest_02_goku.webp', 'rest_03_luffy.webp'];
export const MOMENT_IMAGES = [...exercises, ...wins, ...early];

/** Eine abgeschlossene Runde ist noch kein abgeschlossener Supersatz. */
export function exerciseMoment(before: ActiveSession, after: ActiveSession, now: number) {
  const i = currentIndex(before);
  const item = after.items[i];
  if (!after.current || !item || item.logged.length < item.sets) return;
  const pair = currentPair(before);
  if (pair && (!pair.second || pair.members[0].status !== 'done')) return;
  const index = (before.momentIndex ?? before.startedAt) % exercises.length;
  return { file: exercises[index], at: now, exerciseId: item.exerciseId, pair: !!pair };
}

/** Pro Kategorie rotieren. Ein eigener Abschluss des Benutzers behält Vorrang. */
export function finishImage(session: Session, sessions: Session[], custom: string | null) {
  if (!session.partial && custom && custom !== wins[0]) return custom;
  const pool = session.partial ? early : wins;
  const previous = sessions.filter((s) => s.id !== session.id && !!s.partial === !!session.partial && s.entries.some((e) => e.sets.length));
  return pool[previous.length % pool.length];
}

import type { Entry, Exercise, Plan, PlanItem, Session, SetLog, Workout } from '../types';
import { isLeg, SHORT_LIMIT } from './program';
import { deloadSets, recommendFor, type RecOptions, type Trend } from './progression';

export type ItemStatus = 'todo' | 'done' | 'skipped';

export interface ActiveItem {
  key: string;
  exerciseId: string;
  /** Platz im Plan (Index in workout.items), -1 = zusätzlich */
  slot: number;
  planExerciseId: string | null;
  sets: number;
  repMin: number;
  repMax: number;
  restSec: number | null;
  startKg: number | null;
  optional: boolean;
  /** Supersatz-Partner (Key der nächsten Übung im Plan) */
  pairKey: string | null;
  /** Abgeschlossene Runden vor einem Übungswechsel im Supersatz. */
  pairOffset?: number;
  status: ItemStatus;
  logged: SetLog[];
  /** vorausgefüllte Werte pro Satz */
  targets: SetLog[];
  trend: Trend;
}

export interface RestState {
  startedAt: number;
  endsAt: number;
  durationSec: number;
  pausedLeftMs: number | null;
  pausedAt?: number;
  frozenMs?: number;
}

export interface SetUndo {
  before: Omit<ActiveSession, 'undo'>;
  set: SetLog;
  until: number;
  recordKg?: number;
}

export interface ActiveSession {
  undo?: SetUndo;
  restoredDraft?: SetLog;
  short?: boolean;
  moment?: { file: string; at: number; exerciseId: string; pair: boolean };
  momentIndex?: number;
  gymId?: string;
  gymName?: string;
  restMs?: number;
  id: string;
  workoutId: string;
  workoutName: string;
  date: string;
  startedAt: number;
  items: ActiveItem[];
  current: string | null;
  rest: RestState | null;
  slotCount: number;
  seq: number;
  /** leichte Woche: halbe Sätze, nie schwerer als zuletzt */
  deload?: boolean;
}

/** `opts.today` = Datum der Einheit (Wiedereinstieg nach langer Pause), `opts.deload` = leichte Woche. */
export function buildTargets(item: PlanItem, ex: Exercise, sessions: Session[], opts: RecOptions = {}): { targets: SetLog[]; trend: Trend } {
  const rec = recommendFor(item, ex, sessions, opts);
  return { targets: rec.targets.map((reps) => ({ kg: rec.kg, reps })), trend: rec.trend };
}

export function startSession(
  workout: Workout,
  plan: Plan,
  sessions: Session[],
  now: number,
  date: string,
  opts: { deload?: boolean; short?: boolean } = {},
): ActiveSession {
  const keyOf = (i: number) => `k${i}`;
  const deload = !!opts.deload;
  let lastPairEnd = -1;
  const items: ActiveItem[] = workout.items.map((it, i) => {
    const startPair = i > lastPairEnd && it.supersetWithNext && i + 1 < workout.items.length;
    if (startPair) lastPairEnd = i + 1;
    const ex = plan.exercises.find((e) => e.id === it.exerciseId) ?? fallbackExercise(it.exerciseId);
    const sets = deload ? deloadSets(it.sets) : it.sets;
    const { targets, trend } = buildTargets(it, ex, sessions, { today: date, deload });
    return {
      key: keyOf(i),
      exerciseId: it.exerciseId,
      slot: i,
      planExerciseId: it.exerciseId,
      sets,
      repMin: it.repMin,
      repMax: it.repMax,
      restSec: it.restSec,
      startKg: it.startKg,
      optional: it.optional,
      pairKey: startPair ? keyOf(i + 1) : null,
      status: 'todo',
      logged: [],
      targets: targets.slice(0, sets),
      trend,
    };
  });
  return {
    ...(opts.short ? { short: true } : {}),
    id: `s-${now.toString(36)}`,
    workoutId: workout.id,
    workoutName: workout.name,
    date,
    startedAt: now,
    items,
    current: items[0]?.key ?? null,
    rest: null,
    slotCount: workout.items.length,
    seq: workout.items.length,
    ...(deload ? { deload } : {}),
  };
}

export function fallbackExercise(id: string): Exercise {
  return { id, name: id, muscle: '', image: null, stepKg: 2.5, bodyweight: false };
}

const remaining = (it: ActiveItem | undefined) => !!it && it.status === 'todo' && it.logged.length < it.sets;

export function pairedWithNext(items: ActiveItem[], i: number): boolean {
  const it = items[i];
  return !!it?.pairKey && items[i + 1]?.key === it.pairKey;
}

export function pairedWithPrev(items: ActiveItem[], i: number): boolean {
  return i > 0 && pairedWithNext(items, i - 1);
}

const completedRounds = (it: ActiveItem) => (it.pairOffset ?? 0) + it.logged.length;

/** Zwei Übungen bilden nur so lange ein Paar, wie beide in der Runde vorkommen. */
export function currentPair(session: ActiveSession) {
  const { items } = session;
  const i = currentIndex(session);
  if (i < 0) return null;
  const first = pairedWithPrev(items, i) ? i - 1 : i;
  if (!pairedWithNext(items, first)) return null;
  const a = items[first],
    b = items[first + 1];
  const round = completedRounds(items[i]) + 1;
  const rounds = Math.min(a.sets + (a.pairOffset ?? 0), b.sets + (b.pairOffset ?? 0));
  if (round > rounds || a.status === 'skipped' || b.status === 'skipped') return null;
  if ((a.status === 'done' && completedRounds(a) < round) || (b.status === 'done' && completedRounds(b) < round)) return null;
  return { members: [a, b] as const, round, rounds, second: i !== first };
}

// Trennen gilt nur für diese Einheit. Erst die offene erste Übung fertig machen,
// damit nach einem Wechsel in der Runde kein Armsatz hinter die Beine rutscht.
export function splitSuperset(s: ActiveSession): ActiveSession {
  const pair = currentPair(s);
  if (!pair) return s;
  const [a, b] = pair.members;
  return {
    ...s,
    undo: undefined,
    restoredDraft: undefined,
    current: remaining(a) ? a.key : b.key,
    items: s.items.map((it) => {
      if (it === a) return { ...a, pairKey: null, restSec: a.restSec ?? b.restSec };
      if (it === b) return { ...b, restSec: b.restSec ?? a.restSec };
      return it;
    }),
  };
}

/** Offene Supersätze beim Umsortieren als Einheit behandeln. */
export function openBlocks(session: ActiveSession) {
  const groups: ActiveItem[][] = [];
  const { items } = session;
  for (let i = 0; i < items.length; i++) {
    if (isFixed(session, items[i])) continue;
    if (pairedWithNext(items, i) && !isFixed(session, items[i + 1])) groups.push([items[i], items[++i]]);
    else groups.push([items[i]]);
  }
  return groups;
}

export function restOf(items: ActiveItem[], i: number, defaultRest: number): number {
  const it = items[i];
  if (it.restSec != null) return it.restSec;
  if (pairedWithNext(items, i) && items[i + 1].restSec != null) return items[i + 1].restSec!;
  if (pairedWithPrev(items, i) && items[i - 1].restSec != null) return items[i - 1].restSec!;
  return defaultRest;
}

// Nach «Besetzt» zuerst die noch offene Hälfte der Runde nachholen.
function nextInBlock(items: ActiveItem[], i: number) {
  const a = items[i],
    b = items[i + 1];
  if (pairedWithNext(items, i) && remaining(b) && completedRounds(a) > completedRounds(b)) return b;
  return a;
}

function nextRemaining(items: ActiveItem[], i: number): ActiveItem | null {
  for (let j = i + 1; j < items.length; j++) if (remaining(items[j])) return nextInBlock(items, j);
  for (let j = 0; j < i; j++) if (remaining(items[j])) return nextInBlock(items, j);
  return null;
}

export function currentIndex(s: ActiveSession): number {
  return s.items.findIndex((x) => x.key === s.current);
}

export function currentItem(s: ActiveSession): ActiveItem | null {
  return s.items.find((x) => x.key === s.current) ?? null;
}

export interface CompleteResult {
  session: ActiveSession;
  /** Pause in Sekunden, 0 = keine Pause (Supersatz) */
  restSec: number;
  finished: boolean;
}

/** Satz der aktuellen Übung abschliessen und zum nächsten Schritt springen. */
export function completeSet(s: ActiveSession, set: SetLog, defaultRest: number): CompleteResult {
  const i = currentIndex(s);
  if (i < 0) return { session: s, restSec: 0, finished: true };
  const items = s.items.map((x) => ({ ...x }));
  const it = items[i];
  it.logged = [...it.logged, set];
  if (it.logged.length >= it.sets) it.status = 'done';

  let next: ActiveItem | null;
  let rest: number;
  if (pairedWithNext(items, i) && remaining(items[i + 1])) {
    next = items[i + 1];
    rest = 0;
  } else if (pairedWithPrev(items, i) && remaining(items[i - 1])) {
    next = items[i - 1];
    rest = restOf(items, i, defaultRest);
  } else if (remaining(it)) {
    next = it;
    rest = restOf(items, i, defaultRest);
  } else {
    next = nextRemaining(items, i);
    rest = restOf(items, i, defaultRest);
  }
  const session = { ...s, items, current: next?.key ?? null, rest: null };
  if (!next) return { session, restSec: 0, finished: true };
  return { session, restSec: rest, finished: false };
}

export function editLoggedSet(s: ActiveSession, key: string, index: number, set: SetLog): ActiveSession {
  return {
    ...s,
    items: s.items.map((x) => (x.key === key ? { ...x, logged: x.logged.map((l, j) => (j === index ? set : l)) } : x)),
  };
}

/** Übung überspringen. */
export function skipItem(s: ActiveSession, key: string): { session: ActiveSession; finished: boolean } {
  const i = s.items.findIndex((x) => x.key === key);
  if (i < 0) return { session: s, finished: false };
  const items = s.items.map((x) => (x.key === key ? { ...x, status: (x.logged.length ? 'done' : 'skipped') as ItemStatus } : x));
  let current = s.current;
  if (current === key || !remaining(items.find((x) => x.key === current))) {
    current = pairedWithPrev(items, i) && remaining(items[i - 1]) ? items[i - 1].key : (nextRemaining(items, i)?.key ?? null);
  }
  return { session: { ...s, items, current, rest: null }, finished: current == null };
}

/** Weggelassen, auch wenn vorher schon ein Teil der Sätze geloggt wurde. */
export function isSkipped(it: ActiveItem): boolean {
  return it.status !== 'todo' && it.logged.length < it.sets;
}

/** Übersprungene Übung hinten wieder anstellen (vor die Beine). Die laufende Übung bleibt. */
export function restoreItem(s: ActiveSession, key: string, plan?: Plan): ActiveSession {
  const i = s.items.findIndex((x) => x.key === key);
  if (i < 0 || !isSkipped(s.items[i])) return s;
  const prev = pairedWithPrev(s.items, i) ? s.items[i - 1] : null;
  const next = pairedWithNext(s.items, i) ? s.items[i + 1] : null;
  // Der Partner ist in den Runden weiter: beide laufen einzeln fertig.
  const restored: ActiveItem = { ...s.items[i], status: 'todo', pairKey: null, restSec: s.items[i].restSec ?? next?.restSec ?? prev?.restSec ?? null };
  const items = s.items
    .filter((x) => x.key !== key)
    .map((x) => (x === prev ? { ...x, pairKey: null, restSec: x.restSec ?? restored.restSec } : x === next ? { ...x, restSec: x.restSec ?? restored.restSec } : x));
  const at = itemIsLeg(restored, plan) ? -1 : items.findIndex((it) => !isFixed(s, it) && itemIsLeg(it, plan));
  items.splice(at < 0 ? items.length : at, 0, restored);
  return { ...s, items };
}

const itemIsLeg = (it: ActiveItem, plan?: Plan) => isLeg(plan?.exercises.find((e) => e.id === it.exerciseId)?.muscle);

/** Gibt es nach der laufenden Übung (oder dem Paar) noch etwas, das vorgezogen werden kann? */
export function canDefer(s: ActiveSession): boolean {
  return openBlocks(s).length > 0;
}

/**
 * «Später machen»: den ganzen Block vor die Beine schieben. Offene Supersatzpartner bleiben zusammen.
 * Sind nur noch Beine offen, kommt er danach, sonst würde sich nichts ändern.
 */
export function moveToEnd(s: ActiveSession, key: string, plan?: Plan): ActiveSession {
  const i = s.items.findIndex((x) => x.key === key);
  if (i < 0) return s;
  const leg = (it: ActiveItem) => itemIsLeg(it, plan);
  const items = s.items.map((it, j) => (pairedWithNext(s.items, j) && leg(it) !== leg(s.items[j + 1]) ? { ...it, pairKey: null } : it));
  const first = pairedWithPrev(items, i) && (remaining(items[i - 1]) || (key === s.current && currentPair(s))) ? i - 1 : i;
  const group = items.splice(first, pairedWithNext(items, first) && remaining(items[first + 1]) ? 2 : 1);
  const onlyLegs = items.filter(remaining).every(leg);
  const at = onlyLegs || group.some(leg) ? -1 : items.findIndex((it) => remaining(it) && leg(it));
  items.splice(at < 0 ? items.length : at, 0, ...group);
  return { ...s, items, current: nextRemaining(items, -1)?.key ?? null, rest: null };
}

export function elapsedRest(s: ActiveSession, now: number) {
  const r = s.rest;
  if (!r) return s.restMs ?? 0;
  const stop = r.pausedLeftMs == null ? Math.min(now, r.endsAt) : (r.pausedAt ?? now);
  return (s.restMs ?? 0) + Math.max(0, stop - r.startedAt - (r.frozenMs ?? 0));
}

export function shortLeft(s: ActiveSession, now: number) {
  return s.short ? Math.max(0, s.startedAt + SHORT_LIMIT * 1000 - now) : Infinity;
}

/** Restzeit neu berechnen, sobald ein Satz geloggt, die Pause verlängert oder die Reihenfolge geändert wird. */
export function remainingTime(s: ActiveSession, now: number, defaultRest: number) {
  let sec = s.rest ? restLeftMs(s.rest, now) / 1000 : 0;
  let blocks = 0,
    finalRest = 0;
  for (let i = 0; i < s.items.length; i++) {
    const a = s.items[i],
      b = pairedWithNext(s.items, i) ? s.items[i + 1] : undefined;
    const n = remaining(a) ? a.sets - a.logged.length : 0;
    const m = b && remaining(b) ? b.sets - b.logged.length : 0;
    if (n + m) {
      const ra = restOf(s.items, i, defaultRest),
        rb = b ? restOf(s.items, i + 1, defaultRest) : ra;
      sec += (n + m) * 45 + Math.max(0, n - m) * ra + m * rb;
      finalRest = n > m ? ra : rb;
      blocks++;
    }
    if (b) i++;
  }
  return Math.max(0, sec + Math.max(0, blocks - 1) * 90 - finalRest);
}

export function isFixed(s: ActiveSession, it: ActiveItem): boolean {
  return it.status !== 'todo' || it.key === s.current || !!currentPair(s)?.members.some((m) => m.key === it.key);
}

/** Neue Reihenfolge der offenen Übungen; fixierte bleiben an ihrem Platz. */
export function reorder(s: ActiveSession, openKeys: string[]): ActiveSession {
  const open = s.items.filter((x) => !isFixed(s, x));
  if (open.length !== openKeys.length || !open.every((x) => openKeys.includes(x.key))) return s;
  const byKey = new Map(s.items.map((x) => [x.key, x]));
  let k = 0;
  const items = s.items.map((x) => (isFixed(s, x) ? x : byKey.get(openKeys[k++])!));
  return { ...s, items };
}

/** Übung ersetzen. Bereits geloggte Sätze bleiben bei der alten Übung. */
/**
 * Ersetzt eine Übung. `own`: Wiederholungsbereich der neuen Übung aus dem Plan (falls sie dort vorkommt),
 * sonst gilt der Bereich des Platzes.
 */
export function replaceItem(s: ActiveSession, key: string, ex: Exercise, sessions: Session[], own?: Pick<PlanItem, 'repMin' | 'repMax'>): ActiveSession {
  const i = s.items.findIndex((x) => x.key === key);
  if (i < 0) return s;
  const old = s.items[i];
  const planLike: PlanItem = {
    exerciseId: ex.id,
    sets: Math.max(1, old.sets - old.logged.length),
    repMin: own?.repMin ?? old.repMin,
    repMax: own?.repMax ?? old.repMax,
    startKg: null,
    restSec: old.restSec,
    supersetWithNext: false,
    optional: old.optional,
  };
  // Sätze sind in der leichten Woche schon halbiert: hier nur noch Gewicht und Ziel anpassen
  const { targets, trend } = buildTargets(planLike, ex, sessions, { today: s.date, deload: s.deload });
  const fresh: ActiveItem = {
    ...old,
    exerciseId: ex.id,
    sets: planLike.sets,
    pairOffset: completedRounds(old),
    repMin: planLike.repMin,
    repMax: planLike.repMax,
    startKg: null,
    status: 'todo',
    logged: [],
    targets,
    trend,
  };
  const items = [...s.items];
  let current = s.current;
  if (old.logged.length) {
    const newKey = `k${s.seq}`;
    const previous: ActiveItem = { ...old, status: 'done', sets: old.logged.length, pairKey: null };
    if (pairedWithPrev(items, i)) {
      items[i - 1] = { ...items[i - 1], pairKey: newKey };
      items[i] = { ...fresh, key: newKey };
      items.splice(i - 1, 0, previous);
    } else {
      items[i] = previous;
      items.splice(i + 1, 0, { ...fresh, key: newKey });
    }
    if (current === key) current = newKey;
    return { ...s, items, current, seq: s.seq + 1 };
  }
  items[i] = fresh;
  return { ...s, items };
}

export function startRest(now: number, sec: number): RestState {
  return { startedAt: now, endsAt: now + sec * 1000, durationSec: sec, pausedLeftMs: null };
}

export function restLeftMs(r: RestState, now: number): number {
  return Math.max(0, r.pausedLeftMs ?? r.endsAt - now);
}

export function adjustRest(r: RestState, deltaSec: number, now: number): RestState {
  const left = restLeftMs(r, now);
  const nextLeft = Math.max(0, left + deltaSec * 1000);
  const durationSec = Math.max(1, r.durationSec + (nextLeft - left) / 1000);
  if (r.pausedLeftMs != null) return { ...r, pausedLeftMs: nextLeft, durationSec };
  return { ...r, endsAt: now + nextLeft, durationSec };
}

/** Auch Verlängern und Fortsetzen einer Pause respektieren den festen Trainingsschluss. */
export function limitRest(s: ActiveSession, r: RestState, now: number) {
  const excess = restLeftMs(r, now) - shortLeft(s, now);
  return excess > 0 ? adjustRest(r, -excess / 1000, now) : r;
}

export function toggleRestPause(r: RestState, now: number): RestState {
  if (r.pausedLeftMs != null) return { ...r, frozenMs: (r.frozenMs ?? 0) + now - (r.pausedAt ?? now), endsAt: now + r.pausedLeftMs, pausedLeftMs: null };
  return { ...r, pausedLeftMs: restLeftMs(r, now), pausedAt: now };
}

export function isFinishedAll(s: ActiveSession): boolean {
  return !s.items.some(remaining);
}

/** Abgeschlossene Einheit für die Historie. */
export function toSession(s: ActiveSession, now: number): Session {
  const updatedAt = new Date(now).toISOString();
  if (s.short) now = Math.min(now, s.startedAt + SHORT_LIMIT * 1000);
  const entries: Entry[] = [];
  for (const it of s.items) {
    if (it.logged.length) {
      entries.push({ exerciseId: it.exerciseId, sets: it.logged, plannedSets: it.sets, repMin: it.repMin, repMax: it.repMax });
    } else if (it.status === 'skipped') {
      entries.push({ exerciseId: it.exerciseId, sets: [], skipped: true, plannedSets: it.sets, repMin: it.repMin, repMax: it.repMax });
    }
  }
  // Auch ein vorzeitiges Ende mitten in der letzten Übung ist ein Teiltraining.
  const partial = !s.items.some((it) => it.logged.length) || s.items.some((it) => !it.optional && it.logged.length < it.sets);
  return {
    id: s.id,
    ...(s.short ? { short: true } : {}),
    ...(s.gymId ? { gymId: s.gymId, gymName: s.gymName } : {}),
    ...(s.restMs != null || s.rest ? { restMs: elapsedRest(s, now) } : {}),
    date: s.date,
    workoutId: s.workoutId,
    workoutName: s.workoutName,
    startedAt: s.startedAt,
    endedAt: now,
    durationSec: Math.round((now - s.startedAt) / 1000),
    partial,
    plannedCount: s.slotCount,
    entries,
    updatedAt,
    ...(s.deload ? { deload: true } : {}),
  };
}

export type Change =
  | { id: string; kind: 'replace'; slot: number; from: string; to: string }
  | { id: string; kind: 'skip'; slot: number; exerciseId: string }
  | { id: string; kind: 'order'; order: number[] };

/** Abweichungen vom Plan, für «Nur heute / Im Plan speichern». */
export function detectChanges(s: ActiveSession, workout: Workout): Change[] {
  if (s.short || s.items.some((it) => it.planExerciseId !== workout.items[it.slot]?.exerciseId)) return [];
  const out: Change[] = [];
  for (let slot = 0; slot < workout.items.length; slot++) {
    const its = s.items.filter((x) => x.slot === slot);
    if (!its.length) continue;
    const final = its[its.length - 1];
    const planEx = workout.items[slot].exerciseId;
    const logged = its.some((x) => x.logged.length);
    if (final.exerciseId !== planEx && (final.logged.length || final.status === 'todo')) {
      out.push({ id: `replace-${slot}`, kind: 'replace', slot, from: planEx, to: final.exerciseId });
    } else if (!logged && its.every((x) => x.status === 'skipped') && !workout.items[slot].optional) {
      out.push({ id: `skip-${slot}`, kind: 'skip', slot, exerciseId: planEx });
    }
  }
  // Nur die letzte Variante eines Platzes bestimmt nach einem Tausch seine Position.
  const order = [
    ...new Set(
      s.items
        .map((it) => it.slot)
        .filter((slot) => slot >= 0)
        .reverse(),
    ),
  ].reverse();
  const identity = order.every((v, i) => i === 0 || v > order[i - 1]);
  if (!identity) out.push({ id: 'order', kind: 'order', order });
  return out;
}

/** Übernommene Änderungen in die Einheit des Plans schreiben. */
export function applyChanges(workout: Workout, changes: Change[], defaultRest: number): Workout {
  const n = workout.items.length;
  let order = Array.from({ length: n }, (_, i) => i);
  const orderChange = changes.find((c) => c.kind === 'order');
  if (orderChange && orderChange.kind === 'order') {
    const rest = order.filter((i) => !orderChange.order.includes(i));
    order = [...orderChange.order.filter((i) => i < n), ...rest];
  }
  const removed = new Set(changes.filter((c) => c.kind === 'skip').map((c) => (c as { slot: number }).slot));
  const replaced = new Map<number, string>();
  for (const c of changes) if (c.kind === 'replace') replaced.set(c.slot, c.to);

  const slots = order.filter((i) => !removed.has(i));
  const items = slots.map((slot, pos) => {
    const it = { ...workout.items[slot] };
    if (replaced.has(slot)) it.exerciseId = replaced.get(slot)!;
    const partnerKept = it.supersetWithNext && slots[pos + 1] === slot + 1;
    if (it.supersetWithNext && !partnerKept) {
      it.supersetWithNext = false;
      if (it.restSec == null) it.restSec = workout.items[slot + 1]?.restSec ?? defaultRest;
    }
    return it;
  });
  return { ...workout, items };
}

import type { Entry, Exercise, PlanItem, Session, SetLog } from '../types';
import { sortSessionsDesc } from './sessions';
import { daysBetween } from './format';
import { currentBaseKg, entryBaseKg } from './machine';

export type Trend = 'up' | 'hold' | 'down' | 'new';

/**
 * Warum ↓ oder warum trotz zu wenig Wdh. →:
 * first-set / twice = ↓; fatigue = ein schwacher Satz; new-weight = erste Einheit nach einer Steigerung;
 * progress = unter repMin, aber mehr Wdh. als davor; comeback = nach langer Pause; deload = leichte Woche.
 */
export type Reason = 'first-set' | 'twice' | 'fatigue' | 'new-weight' | 'progress' | 'comeback' | 'deload';

/** So viele Wdh. darf Satz 1 unter repMin liegen, ohne dass ↓ kommt (nach Steigerung oder mit Fortschritt). */
export const FIRST_SET_TOLERANCE = 2;

export interface LastPerformance {
  date: string;
  sessionId: string;
  sets: SetLog[];
  /** Planwerte dieser Einheit (im Entry gespeichert), falls vorhanden */
  plannedSets?: number;
  repMin?: number;
  repMax?: number;
  /** vor der letzten Erholung (leichte Woche oder Pause), zählt nicht für den Stillstand */
  beforeBreak?: boolean;
}

export interface Recommendation {
  trend: Trend;
  /** empfohlenes Gewicht; null = Körpergewicht ohne Zusatz */
  kg: number | null;
  /** Ziel-Wdh. pro Satz, Länge = item.sets */
  targets: number[];
  last: LastPerformance | null;
  lastKg: number | null;
  reason: Reason | null;
  /** Anzahl Einheiten mit gleichem Gewicht ohne Plus (0 = kein Stillstand) */
  stalled: number;
  /** Tage seit dem letzten Training (nur beim Wiedereinstieg) */
  gapDays?: number;
}

export type Range = Pick<PlanItem, 'sets' | 'repMin' | 'repMax'>;

/** Übung für den Verlauf: mit Grundgewicht werden frühere Einheiten auf die aktuelle Maschine umgerechnet. */
export type ExerciseRef = Pick<Exercise, 'id' | 'stepKg'> & Partial<Pick<Exercise, 'baseKg' | 'bodyweight'>>;

/** Ab so vielen Einheiten ohne Plus beim gleichen Gewicht gilt es als Stillstand. */
export const STALL_SESSIONS = 3;

export function roundKg(kg: number): number {
  return Math.round(kg * 100) / 100;
}

/** Bereich, mit dem eine Einheit bewertet wird: ihre eigenen Planwerte, sonst die aktuellen. */
export function rangeOf(p: Pick<LastPerformance, 'plannedSets' | 'repMin' | 'repMax'>, fallback: Range): Range {
  return { sets: p.plannedSets ?? fallback.sets, repMin: p.repMin ?? fallback.repMin, repMax: p.repMax ?? fallback.repMax };
}

/** Arbeitsgewicht einer Einheit = schwerster Satz. */
export function workingKg(sets: SetLog[]): number | null {
  const kgs = sets.map((s) => s.kg).filter((k): k is number => k != null);
  return kgs.length ? Math.max(...kgs) : null;
}

export interface Assessment {
  trend: 'up' | 'hold' | 'down';
  reason: Reason | null;
}

/**
 * Bewertung einer Einheit (Double Progression).
 * ↑ wenn alle geplanten Sätze repMax erreichen; ab 2 Sätzen darf insgesamt 1 Wdh. fehlen.
 * ↓ wenn Satz 1 unter repMin liegt oder zweimal in Folge (gleiches Gewicht) ein Satz darunter.
 * Kein ↓, solange es vorwärts geht: mehr Wdh. als davor beim gleichen Gewicht, oder erste Einheit
 * nach einer Steigerung, beides nur mit Satz 1 höchstens FIRST_SET_TOLERANCE unter repMin.
 * `prev` = die Einheit davor.
 */
export function assess(sets: SetLog[], range: Range, prev?: { sets: SetLog[]; range: Range } | null): Assessment | null {
  if (!sets.length) return null;
  const reps = sets.map((s) => s.reps);
  const kg = workingKg(sets);
  const before = prev?.sets.length ? prev : null;
  const sameKg = !!before && workingKg(before.sets) === kg;
  const increased = !!before && (kg ?? 0) > (workingKg(before.sets) ?? 0);
  const improved = sameKg && repSum(sets, range.sets, before.sets.length) > repSum(before.sets, range.sets, sets.length);
  if (reps[0] < range.repMin) {
    if (reps[0] >= range.repMin - FIRST_SET_TOLERANCE) {
      if (increased) return { trend: 'hold', reason: 'new-weight' };
      if (improved) return { trend: 'hold', reason: 'progress' };
    }
    return { trend: 'down', reason: 'first-set' };
  }
  const capped = reps.slice(0, Math.max(range.sets, 1)).reduce((n, r) => n + Math.min(r, range.repMax), 0);
  const slack = range.sets >= 2 ? 1 : 0;
  if (sets.length >= range.sets && capped >= range.sets * range.repMax - slack) return { trend: 'up', reason: null };
  if (Math.min(...reps) < range.repMin) {
    const prevBelow = sameKg && Math.min(...before.sets.map((s) => s.reps)) < before.range.repMin;
    if (!prevBelow) return { trend: 'hold', reason: 'fatigue' };
    return improved ? { trend: 'hold', reason: 'progress' } : { trend: 'down', reason: 'twice' };
  }
  return { trend: 'hold', reason: null };
}

/** Summe der Wdh. der ersten Sätze (höchstens so viele wie geplant und wie beide Einheiten haben). */
function repSum(sets: SetLog[], planned: number, otherCount: number): number {
  const n = Math.max(1, Math.min(planned, sets.length, otherCount));
  return sets.slice(0, n).reduce((a, s) => a + s.reps, 0);
}

/** Nur der Trend (z.B. für Listen). */
export function evaluate(sets: SetLog[], range: Range, prev?: { sets: SetLog[]; range: Range } | null): 'up' | 'hold' | 'down' | null {
  return assess(sets, range, prev)?.trend ?? null;
}

/** Liegen mehr als so viele Tage zwischen zwei Einheiten, war das eine Erholung (wie eine leichte Woche). */
export const BREAK_DAYS = 7;

/** Erholung zwischen zwei aufeinanderfolgenden Einheiten: die neuere gehört zur leichten Woche oder davor lag eine Pause. */
export function isBreak(older: Pick<Session, 'date'>, newer: Pick<Session, 'date' | 'deload'>): boolean {
  return !!newer.deload || daysBetween(older.date, newer.date) > BREAK_DAYS;
}

/** Leichte Woche: halbe Sätze, aufgerundet. */
export function deloadSets(sets: number): number {
  return Math.max(1, Math.ceil(sets / 2));
}

/**
 * Letzte Einheiten dieser Übung, neueste zuerst (unabhängig von der Einheit im Plan).
 * Einheiten der leichten Woche zählen nicht; was vor einer Erholung liegt, ist markiert.
 * Mit Übung statt ID: kg in Scheiben der aktuellen Maschine (gleiches Gesamtgewicht, auf den Schritt gerundet).
 */
export function recentPerformances(sessions: Session[], exercise: string | ExerciseRef, n = STALL_SESSIONS, excludeSessionId?: string): LastPerformance[] {
  const exerciseId = typeof exercise === 'string' ? exercise : exercise.id;
  const onMachine = typeof exercise === 'string' ? (sets: SetLog[]) => sets : toCurrentMachine(exercise);
  const out: LastPerformance[] = [];
  let newer: Session | null = null;
  let broke = false;
  for (const s of sortSessionsDesc(sessions)) {
    if (s.id === excludeSessionId) continue;
    if (newer && isBreak(s, newer)) broke = true;
    newer = s;
    if (s.deload) continue;
    const e = s.entries.find((en) => en.exerciseId === exerciseId && en.sets.some(set => !set.excluded));
    if (!e) continue;
    out.push({ date: s.date, sessionId: s.id, sets: onMachine(e.sets.filter(set => !set.excluded), e), plannedSets: e.plannedSets, repMin: e.repMin, repMax: e.repMax, ...(broke ? { beforeBreak: true } : {}) });
    if (out.length >= n) break;
  }
  return out;
}

export function lastPerformance(sessions: Session[], exercise: string | ExerciseRef, excludeSessionId?: string): LastPerformance | null {
  return recentPerformances(sessions, exercise, 1, excludeSessionId)[0] ?? null;
}

/** Sätze einer früheren Einheit in Scheiben der aktuellen Maschine (nur bei anderem Grundgewicht). */
function toCurrentMachine(exercise: ExerciseRef) {
  const now = currentBaseKg(exercise);
  const step = exercise.stepKg > 0 ? exercise.stepKg : 0;
  return (sets: SetLog[], entry: Pick<Entry, 'baseKg'>): SetLog[] => {
    const shift = entryBaseKg(entry, exercise) - now;
    if (!shift) return sets;
    const snap = (kg: number) => roundKg(Math.max(0, step ? Math.round(kg / step) * step : kg));
    return sets.map((x) => (x.kg == null ? x : { ...x, kg: snap(x.kg + shift) }));
  };
}

/**
 * Stillstand: die letzten STALL_SESSIONS Einheiten seit der letzten Erholung mit gleichem Gewicht,
 * und die neueren haben die älteste nicht übertroffen (Summe der Wdh.). Gibt die Anzahl zurück, sonst 0.
 */
export function stallCount(history: LastPerformance[], plannedSets: number): number {
  if (history.length < STALL_SESSIONS) return 0;
  const win = history.slice(0, STALL_SESSIONS);
  if (win.some((p) => p.beforeBreak)) return 0;
  const kg = workingKg(win[0].sets);
  if (win.some((p) => workingKg(p.sets) !== kg)) return 0;
  const n = Math.min(plannedSets, ...win.map((p) => p.sets.length));
  if (n < 1) return 0;
  const score = (p: LastPerformance) => p.sets.slice(0, n).reduce((a, s) => a + s.reps, 0);
  const oldest = score(win[win.length - 1]);
  return win.slice(0, -1).every((p) => score(p) <= oldest) ? STALL_SESSIONS : 0;
}

/**
 * Empfehlung für die nächste Einheit. `history` = letzte Einheiten dieser Übung, neueste zuerst
 * (oder nur die letzte). Bewertet wird mit den Planwerten der letzten Einheit, das Ziel gilt für `item`.
 */
export function recommend(
  item: PlanItem,
  exercise: Pick<Exercise, 'stepKg' | 'bodyweight'>,
  history: LastPerformance[] | LastPerformance | null,
): Recommendation {
  const list = history == null ? [] : Array.isArray(history) ? history : [history];
  const last = list[0] ?? null;
  const n = Math.max(1, item.sets);
  const fill = (r: number) => Array.from({ length: n }, () => r);
  if (!last || !last.sets.length) {
    const kg = exercise.bodyweight ? (item.startKg && item.startKg > 0 ? item.startKg : null) : (item.startKg ?? 0);
    return { trend: 'new', kg, targets: fill(item.repMin), last: null, lastKg: null, reason: null, stalled: 0 };
  }
  const prev = list[1] ? { sets: list[1].sets, range: rangeOf(list[1], item) } : null;
  const { trend, reason } = assess(last.sets, rangeOf(last, item), prev)!;
  const lastKg = workingKg(last.sets);
  const step = exercise.stepKg;
  if (trend === 'up') {
    return { trend, kg: roundKg((lastKg ?? 0) + step), targets: fill(item.repMin), last, lastKg, reason, stalled: 0 };
  }
  if (trend === 'down') {
    let kg: number | null = lastKg == null ? null : roundKg(Math.max(0, lastKg - step));
    if (exercise.bodyweight && !kg) kg = null;
    if (!exercise.bodyweight && kg == null) kg = 0;
    return { trend, kg, targets: fill(item.repMin), last, lastKg, reason, stalled: 0 };
  }
  const lastReps = last.sets.map((s) => s.reps);
  const targets = Array.from({ length: n }, (_, i) => {
    const base = lastReps[i] ?? lastReps[lastReps.length - 1];
    return Math.min(item.repMax, Math.max(item.repMin, base + 1));
  });
  const kg = exercise.bodyweight && !lastKg ? null : lastKg;
  return { trend, kg, targets, last, lastKg, reason, stalled: stallCount(list, item.sets) };
}

/** Ab so vielen Tagen ohne jedes Training startet die nächste Einheit leichter. */
export const COMEBACK_DAYS = 14;
/** So viel leichter beim Wiedereinstieg (auf ganze Schritte gerundet). */
export const COMEBACK_DROP = 0.1;

export interface RecOptions {
  /** diese Einheit nicht mitzählen */
  exclude?: string;
  /** heutiges Datum (YYYY-MM-DD); ohne Datum kein Wiedereinstieg */
  today?: string;
  /** leichte Woche: nie schwerer als zuletzt, Ziel repMin (die Sätze halbiert startSession) */
  deload?: boolean;
}

/** Empfehlung direkt aus dem Verlauf. */
export function recommendFor(item: PlanItem, exercise: ExerciseRef & Pick<Exercise, 'bodyweight'>, sessions: Session[], opts: RecOptions = {}): Recommendation {
  let rec = recommend(item, exercise, recentPerformances(sessions, exercise, STALL_SESSIONS, opts.exclude));
  const gap = opts.today ? daysSinceTraining(sessions, opts.today, opts.exclude) : null;
  // eine Woche ohne Training ist schon Erholung: kein Stillstand-Tipp
  if (gap != null && gap > BREAK_DAYS) rec = { ...rec, stalled: 0 };
  if (gap != null && gap >= COMEBACK_DAYS) rec = comeback(rec, item, exercise, gap);
  return opts.deload && rec.last ? deload(rec, item) : rec;
}

/** Tage seit der letzten Einheit (egal welche), null ohne Verlauf. */
export function daysSinceTraining(sessions: Session[], today: string, exclude?: string): number | null {
  const last = sortSessionsDesc(sessions.filter((s) => s.id !== exclude))[0];
  return last ? daysBetween(last.date, today) : null;
}

/** Leichte Woche: nie schwerer als letztes Mal (ein fälliges ↓ bleibt), Ziel repMin, kein Steigern. */
function deload(rec: Recommendation, item: PlanItem): Recommendation {
  const kg = rec.kg != null && rec.lastKg != null ? Math.min(rec.kg, rec.lastKg) : rec.kg;
  const targets = Array.from({ length: Math.max(1, item.sets) }, () => item.repMin);
  return { ...rec, trend: (kg ?? 0) < (rec.lastKg ?? 0) ? 'down' : 'hold', kg, targets, reason: 'deload', stalled: 0 };
}

/**
 * Nach langer Pause: vom letzten Gewicht (bzw. dem tieferen empfohlenen) rund 10 % des Gesamtgewichts weg,
 * auf ganze Schritte gerundet; ist ein Schritt dafür zu gross, Gewicht halten. Ziel = repMin, kein Steigern.
 */
function comeback(rec: Recommendation, item: PlanItem, exercise: ExerciseRef, gapDays: number): Recommendation {
  if (!rec.last) return rec;
  const targets = Array.from({ length: Math.max(1, item.sets) }, () => item.repMin);
  const base = rec.lastKg == null ? null : rec.kg == null ? rec.lastKg : Math.min(rec.kg, rec.lastKg);
  if (!base) return { ...rec, trend: 'hold', targets, reason: 'comeback', stalled: 0, gapDays };
  const total = base + currentBaseKg(exercise);
  const drop = exercise.stepKg > 0 ? exercise.stepKg * Math.round((total * COMEBACK_DROP) / exercise.stepKg) : 0;
  const kg = roundKg(Math.max(0, base - drop));
  return { ...rec, trend: kg < (rec.lastKg ?? 0) ? 'down' : 'hold', kg, targets, reason: 'comeback', stalled: 0, gapDays };
}

/** Ab diesem Sprung (in % des Arbeitsgewichts) ist ein enger Wdh.-Bereich kaum zu halten. */
export const BIG_JUMP_PCT = 15;

/**
 * Hinweis für den Plan-Editor: Sprung in % des aktuellen Gesamtgewichts (letzte Einheit, sonst Startgewicht,
 * plus Grundgewicht) und ein Bereich, der ihn auffängt (grob 2.5 % Last pro Wdh.). null = Sprung klein oder Bereich breit genug.
 */
export function jumpHint(
  item: Pick<PlanItem, 'repMin' | 'repMax' | 'startKg'>,
  exercise: ExerciseRef,
  sessions: Session[],
): { pct: number; repMin: number; repMax: number } | null {
  const last = lastPerformance(sessions, exercise);
  const plates = (last && workingKg(last.sets)) || item.startKg;
  const kg = plates == null ? null : plates + currentBaseKg(exercise);
  if (!kg || kg <= 0 || exercise.stepKg <= 0) return null;
  const pct = Math.round((exercise.stepKg / kg) * 100);
  if (pct < BIG_JUMP_PCT) return null;
  const repMax = item.repMin + Math.ceil(pct / 2.5);
  return repMax > item.repMax ? { pct, repMin: item.repMin, repMax } : null;
}

export interface TrendSummary {
  up: number;
  down: number;
  hold: number;
  fresh: number;
}

export function summarize(trends: Trend[]): TrendSummary {
  const s: TrendSummary = { up: 0, down: 0, hold: 0, fresh: 0 };
  for (const t of trends) {
    if (t === 'up') s.up++;
    else if (t === 'down') s.down++;
    else if (t === 'hold') s.hold++;
    else s.fresh++;
  }
  return s;
}

/** Exakte Schwelle im letzten Satz. Keine Hochrechnung bei gemischten Gewichten. */
export function liveGoal(logged: SetLog[], kg: number | null, range: Range, step: number) {
  if (logged.length !== range.sets - 1 || logged.some(s => s.excluded || (s.kg ?? 0) !== (kg ?? 0))) return null;
  for (let n = range.repMin; n <= range.repMax; n++) {
    if (assess([...logged, { kg, reps: n }], range)?.trend === 'up') return { reps: n, next: roundKg((kg ?? 0) + step) };
  }
  return null;
}

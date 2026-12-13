import { useSyncExternalStore } from 'react';
import type { BackupFile, Plan, Session, SetLog, Settings, Workout } from '../types';
import { DEFAULT_SETTINGS } from '../types';
import { kv, sessionsDb } from '../data/db';
import { seedPlanData, seedSessions } from '../data/seed';
import { migratePlan } from '../lib/catalog';
import { backup, type BackupStatus } from '../data/backup';
import { prefetchImages, refreshChangedImages, setImageRepo } from '../data/images';
import { buildBackup, mergeBackups } from '../lib/backupFormat';
import { localDate } from '../lib/format';
import {
  adjustRest, applyChanges, completeSet, detectChanges, editLoggedSet, moveToEnd, reorder, replaceItem,
  skipItem, startRest, startSession, toggleRestPause, toSession, type ActiveSession, type Change,
} from '../lib/active';
import { lastCycleSession } from '../lib/sessions';
import { stampBaseKg } from '../lib/machine';
import { deloadActive, endDeloadPatch, snoozeDeloadPatch, startDeloadPatch } from '../lib/deload';
import { keepAwake } from '../lib/wakelock';
import { setSoundInSilent } from '../lib/sound';

export interface FinishState {
  sessionId: string;
  workoutId: string;
  changes: Change[];
  choices: Record<string, 'today' | 'plan'>;
  names: Record<string, string>;
}

export interface State {
  ready: boolean;
  setupDone: boolean;
  plan: Plan;
  sessions: Session[];
  settings: Settings;
  active: ActiveSession | null;
  finish: FinishState | null;
  backup: BackupStatus;
  updatedAt: string;
  /** gelöschte Einheiten (ID → Zeitpunkt) fürs Zusammenführen */
  deleted: Record<string, string>;
}

let state: State = {
  ready: false,
  setupDone: false,
  plan: { version: 1, cycle: [], finishImage: null, exercises: [], workouts: [] },
  sessions: [],
  settings: DEFAULT_SETTINGS,
  active: null,
  finish: null,
  backup: backup.status,
  updatedAt: new Date(0).toISOString(),
  deleted: {},
};

const listeners = new Set<() => void>();

function setState(patch: Partial<State>): void {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}

export function getState(): State {
  return state;
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export function useApp(): State {
  return useSyncExternalStore(subscribe, () => state);
}

backup.subscribe(() => setState({ backup: backup.status }));

async function snapshot(): Promise<BackupFile> {
  return buildBackup(state.plan, state.settings, state.sessions, state.updatedAt, state.deleted);
}

/** Notfall-Export für die Fehleranzeige: liest direkt aus der Datenbank, falls der Start nicht geklappt hat. */
export async function rescueBackup(): Promise<BackupFile> {
  if (state.ready && state.setupDone) return snapshot();
  const [plan, settings, sessions, updatedAt, deleted] = await Promise.all([
    kv.get<Plan>('plan'),
    kv.get<Settings>('settings'),
    sessionsDb.all(),
    kv.get<string>('updatedAt'),
    kv.get<Record<string, string>>('deleted'),
  ]);
  return buildBackup(plan ?? state.plan, { ...DEFAULT_SETTINGS, ...(settings ?? {}) }, sessions, updatedAt ?? state.updatedAt, deleted ?? {});
}

/** GitHub-Stand eines anderen Geräts übernehmen (Einheiten vereinigen, neuerer Plan gewinnt). */
async function mergeRemote(remote: BackupFile): Promise<{ remoteBehind: boolean }> {
  const { file, localChanged, remoteBehind } = mergeBackups(await snapshot(), remote);
  if (localChanged) {
    const { plan } = migratePlan(file.plan);
    const deleted = file.deleted ?? {};
    await kv.set('plan', plan);
    await sessionsDb.replaceAll(file.sessions);
    await kv.set('deleted', deleted);
    await kv.set('updatedAt', file.updatedAt);
    const planChanged = plan !== state.plan;
    setState({ plan, sessions: file.sessions, deleted, updatedAt: file.updatedAt });
    if (planChanged) void prefetchImages(allImages(plan));
  }
  return { remoteBehind };
}

async function touch(backupDelay = 10_000): Promise<void> {
  const updatedAt = new Date().toISOString();
  setState({ updatedAt });
  await kv.set('updatedAt', updatedAt);
  backup.markDirty(backupDelay);
}

export function allImages(plan: Plan): (string | null)[] {
  return [plan.finishImage, ...plan.workouts.map((w) => w.image), ...plan.exercises.map((e) => e.image)];
}

export async function init(): Promise<void> {
  const [storedPlan, settings, sessions, active, finish, setupDone, updatedAt, deleted] = await Promise.all([
    kv.get<Plan>('plan'),
    kv.get<Settings>('settings'),
    sessionsDb.all(),
    kv.get<ActiveSession>('active'),
    kv.get<FinishState>('finish'),
    kv.get<boolean>('setupDone'),
    kv.get<string>('updatedAt'),
    kv.get<Record<string, string>>('deleted'),
  ]);
  const migrated = storedPlan ? migratePlan(storedPlan) : null;
  const plan = migrated?.plan ?? null;
  const s = { ...DEFAULT_SETTINGS, ...(settings ?? {}) };
  setImageRepo(s.repo);
  setSoundInSilent(s.soundInSilent);
  backup.init(snapshot, () => state.settings.repo, mergeRemote);
  setState({
    ready: true,
    setupDone: !!setupDone && !!plan,
    plan: plan ?? state.plan,
    settings: s,
    sessions,
    active: active ?? null,
    finish: finish ?? null,
    updatedAt: updatedAt ?? state.updatedAt,
    deleted: deleted ?? {},
    backup: backup.status,
  });
  if (migrated?.changed && setupDone) await savePlan(migrated.plan);
  // erst alles Fehlende laden, dann prüfen, ob sich Bilder in liftlog-data geändert haben
  if (plan) void prefetchImages(allImages(plan)).then(() => refreshChangedImages());
  if (navigator.storage?.persist) void navigator.storage.persist().catch(() => undefined);
}

/* ---------- Einrichtung, Import ---------- */

/** Mit Seed starten. `overwrite`: vorhandenes Backup auf GitHub ersetzen statt zusammenführen. */
export async function setupFresh(overwrite = false): Promise<void> {
  const plan = seedPlanData();
  const sessions = seedSessions(plan);
  await kv.set('plan', plan);
  await sessionsDb.replaceAll(sessions);
  await kv.set('settings', state.settings);
  await kv.set('deleted', {});
  await kv.set('setupDone', true);
  if (overwrite) backup.overwriteNext();
  setState({ plan, sessions, deleted: {}, setupDone: true });
  await touch(2000);
  void prefetchImages(allImages(plan));
}

export async function loadBackupFile(file: BackupFile, fromRemote: boolean): Promise<void> {
  const settings = { ...DEFAULT_SETTINGS, ...file.settings };
  const migrated = migratePlan(file.plan);
  await kv.set('plan', file.plan);
  await kv.set('settings', settings);
  await sessionsDb.replaceAll(file.sessions);
  await kv.set('deleted', file.deleted ?? {});
  await kv.set('setupDone', true);
  await kv.set('updatedAt', file.updatedAt);
  setImageRepo(settings.repo);
  setState({ plan: file.plan, settings, sessions: file.sessions, deleted: file.deleted ?? {}, setupDone: true, updatedAt: file.updatedAt });
  if (fromRemote) backup.markSynced(file.updatedAt);
  else backup.overwriteNext(); // Import ersetzt bewusst auch das Backup
  if (migrated.changed) await savePlan(migrated.plan);
  else if (!fromRemote) await touch(2000);
  void prefetchImages(allImages(migrated.plan));
}

/* ---------- Plan, Einstellungen ---------- */

export async function savePlan(plan: Plan): Promise<void> {
  const next = { ...plan, updatedAt: new Date().toISOString() };
  setState({ plan: next });
  await kv.set('plan', next);
  await touch();
}

export async function saveWorkout(w: Workout): Promise<void> {
  const exists = state.plan.workouts.some((x) => x.id === w.id);
  await savePlan({
    ...state.plan,
    workouts: exists ? state.plan.workouts.map((x) => (x.id === w.id ? w : x)) : [...state.plan.workouts, w],
  });
}

/** Gerätebezogene Schalter: werden gespeichert und beim nächsten Backup mitgenommen, lösen aber keinen eigenen Commit aus. */
const QUIET_SETTINGS: (keyof Settings)[] = ['sound', 'autoRest', 'keepAwake', 'soundInSilent', 'restPush', 'deloadUntil', 'deloadSnoozeUntil'];

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const settings = { ...state.settings, ...patch };
  setState({ settings });
  await kv.set('settings', settings);
  if (patch.repo) setImageRepo(patch.repo);
  if (patch.soundInSilent != null) setSoundInSilent(patch.soundInSilent);
  if ((Object.keys(patch) as (keyof Settings)[]).every((k) => QUIET_SETTINGS.includes(k))) return;
  await touch();
}

/* ---------- Leichte Woche ---------- */

export async function startDeload(): Promise<void> {
  await updateSettings(startDeloadPatch(localDate()));
}

export async function snoozeDeload(): Promise<void> {
  await updateSettings(snoozeDeloadPatch(localDate()));
}

export async function endDeload(): Promise<void> {
  await updateSettings(endDeloadPatch(localDate()));
}

export async function skipOptionalInCycle(): Promise<void> {
  const last = lastCycleSession(state.plan, state.sessions);
  if (last) await updateSettings({ cycleSkipAfter: last.id });
}

/* ---------- Training ---------- */

async function setActive(active: ActiveSession | null): Promise<void> {
  setState({ active });
  if (active) await kv.set('active', active);
  else await kv.del('active');
}

export async function startWorkout(workoutId: string): Promise<void> {
  const w = state.plan.workouts.find((x) => x.id === workoutId);
  if (!w) return;
  const now = Date.now();
  const date = localDate(new Date(now));
  await setActive(startSession(w, state.plan, state.sessions, now, date, { deload: deloadActive(state.settings, date) }));
  if (state.settings.keepAwake) void keepAwake(true);
}

export function resumeAwake(): void {
  if (state.active && state.settings.keepAwake) void keepAwake(true);
}

export type LogOutcome = 'rest' | 'next' | 'finished';

export async function logSet(set: SetLog): Promise<LogOutcome> {
  const a = state.active;
  if (!a) return 'finished';
  const r = completeSet(a, set, state.settings.defaultRestSec);
  if (r.finished) {
    await setActive(r.session);
    await finishWorkout();
    return 'finished';
  }
  const rest = r.restSec > 0 && state.settings.autoRest ? startRest(Date.now(), r.restSec) : null;
  await setActive({ ...r.session, rest });
  return rest ? 'rest' : 'next';
}

export async function editSet(key: string, index: number, set: SetLog): Promise<void> {
  if (state.active) await setActive(editLoggedSet(state.active, key, index, set));
}

export async function skipCurrent(key: string): Promise<boolean> {
  if (!state.active) return true;
  const r = skipItem(state.active, key);
  await setActive(r.session);
  if (r.finished) {
    await finishWorkout();
    return true;
  }
  return false;
}

export async function laterCurrent(key: string): Promise<void> {
  if (state.active) await setActive(moveToEnd(state.active, key));
}

export async function reorderActive(openKeys: string[]): Promise<void> {
  if (state.active) await setActive(reorder(state.active, openKeys));
}

export async function replaceCurrent(key: string, exerciseId: string): Promise<void> {
  const ex = state.plan.exercises.find((e) => e.id === exerciseId);
  const own = state.plan.workouts.flatMap((w) => w.items).find((x) => x.exerciseId === exerciseId);
  if (state.active && ex) await setActive(replaceItem(state.active, key, ex, state.sessions, own));
}

export async function restAdjust(delta: number): Promise<void> {
  const a = state.active;
  if (a?.rest) await setActive({ ...a, rest: adjustRest(a.rest, delta, Date.now()) });
}

export async function restToggle(): Promise<void> {
  const a = state.active;
  if (a?.rest) await setActive({ ...a, rest: toggleRestPause(a.rest, Date.now()) });
}

export async function restEnd(): Promise<void> {
  const a = state.active;
  if (a?.rest) await setActive({ ...a, rest: null });
}

export async function finishWorkout(): Promise<void> {
  const a = state.active;
  if (!a) return;
  const session = stampBaseKg(toSession(a, Date.now()), state.plan);
  const workout = state.plan.workouts.find((w) => w.id === a.workoutId);
  const changes = workout ? detectChanges(a, workout) : [];
  const names: Record<string, string> = {};
  for (const e of state.plan.exercises) names[e.id] = e.name;
  const finish: FinishState = {
    sessionId: session.id,
    workoutId: a.workoutId,
    changes,
    choices: Object.fromEntries(changes.map((c) => [c.id, 'today' as const])),
    names,
  };
  const sessions = [...state.sessions.filter((s) => s.id !== session.id), session];
  await sessionsDb.put(session);
  await kv.set('finish', finish);
  setState({ sessions, finish });
  await setActive(null);
  void keepAwake(false);
  await touch();
}

export async function discardWorkout(): Promise<void> {
  await setActive(null);
  void keepAwake(false);
}

export async function setFinishChoice(id: string, choice: 'today' | 'plan'): Promise<void> {
  if (!state.finish) return;
  const finish = { ...state.finish, choices: { ...state.finish.choices, [id]: choice } };
  setState({ finish });
  await kv.set('finish', finish);
}

export async function confirmFinish(): Promise<void> {
  const f = state.finish;
  if (!f) return;
  const accepted = f.changes.filter((c) => f.choices[c.id] === 'plan');
  const w = state.plan.workouts.find((x) => x.id === f.workoutId);
  setState({ finish: null });
  await kv.del('finish');
  if (accepted.length && w) {
    await saveWorkout(applyChanges(w, accepted, state.settings.defaultRestSec));
  }
  backup.schedule(300);
}

/* ---------- Verlauf ---------- */

export async function saveSession(s: Session): Promise<void> {
  const next = { ...s, updatedAt: new Date().toISOString() };
  setState({ sessions: state.sessions.map((x) => (x.id === s.id ? next : x)) });
  await sessionsDb.put(next);
  await touch();
}

export async function deleteSession(id: string): Promise<void> {
  const deleted = { ...state.deleted, [id]: new Date().toISOString() };
  setState({ sessions: state.sessions.filter((x) => x.id !== id), deleted });
  await sessionsDb.remove(id);
  await kv.set('deleted', deleted);
  await touch();
}

export function backupNow(): Promise<void> {
  return backup.run();
}

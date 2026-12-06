import type { BackupFile, Plan, Session, Settings } from '../types';
import { DEFAULT_SETTINGS } from '../types';
import { sortSessionsDesc } from './sessions';
import { entryBaseKg } from './machine';

export function buildBackup(plan: Plan, settings: Settings, sessions: Session[], updatedAt: string, deleted: Record<string, string> = {}): BackupFile {
  return {
    app: 'liftlog',
    schema: 1,
    updatedAt,
    plan,
    settings,
    sessions: sortSessionsDesc(sessions).reverse(),
    deleted,
  };
}

export interface MergeResult {
  file: BackupFile;
  /** lokal hat sich etwas geändert (vom GitHub-Stand übernommen) */
  localChanged: boolean;
  /** GitHub kennt noch nicht alles von hier → hochladen */
  remoteBehind: boolean;
}

const newer = (a?: string | null, b?: string | null) => (a ?? '') > (b ?? '');

/** Gleiche Werte, unabhängig von der Reihenfolge der Schlüssel. */
function sameValues(a: object, b: object): boolean {
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => JSON.stringify(x[k] ?? null) === JSON.stringify(y[k] ?? null));
}

/**
 * Zwei Stände zusammenführen, ohne Einheiten zu verlieren:
 * Einheiten nach ID vereinigt (bei beiden: neueres `updatedAt` gewinnt), gelöschte bleiben gelöscht,
 * Plan: neueres `updatedAt` gewinnt, Einstellungen: die von diesem Gerät.
 */
export function mergeBackups(local: BackupFile, remote: BackupFile): MergeResult {
  const deleted: Record<string, string> = { ...(remote.deleted ?? {}) };
  for (const [id, at] of Object.entries(local.deleted ?? {})) if (newer(at, deleted[id]) || !deleted[id]) deleted[id] = at;

  const byId = new Map<string, Session>(local.sessions.map((s) => [s.id, s]));
  for (const s of remote.sessions) {
    const mine = byId.get(s.id);
    if (!mine || newer(s.updatedAt, mine.updatedAt)) byId.set(s.id, s);
  }
  const sessions = sortSessionsDesc([...byId.values()].filter((s) => !deleted[s.id])).reverse();
  const plan = newer(remote.plan.updatedAt, local.plan.updatedAt) ? remote.plan : local.plan;

  const localSet = new Set(local.sessions);
  const remoteJson = new Map(remote.sessions.map((x) => [x.id, JSON.stringify(x)]));
  const sameKeys = (a: Record<string, string> = {}, b: Record<string, string> = {}) =>
    Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k] === v);
  const localChanged = plan !== local.plan || sessions.length !== local.sessions.length || sessions.some((s) => !localSet.has(s)) || !sameKeys(deleted, local.deleted);
  const remoteBehind =
    (plan !== remote.plan && JSON.stringify(plan) !== JSON.stringify(remote.plan)) ||
    sessions.length !== remote.sessions.length ||
    sessions.some((s) => remoteJson.get(s.id) !== JSON.stringify(s)) ||
    !sameKeys(deleted, remote.deleted) ||
    !sameValues(local.settings, remote.settings);
  return {
    file: { ...local, updatedAt: newer(remote.updatedAt, local.updatedAt) ? remote.updatedAt : local.updatedAt, plan, sessions, deleted },
    localChanged,
    remoteBehind,
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export function parseBackup(text: string): BackupFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Datei ist kein gültiges JSON');
  }
  if (!isObj(data) || !isObj(data.plan) || !Array.isArray(data.sessions)) throw new Error('Keine LiftLog-Datei');
  const plan = data.plan as unknown as Plan;
  if (!Array.isArray(plan.workouts) || !Array.isArray(plan.exercises) || !Array.isArray(plan.cycle)) throw new Error('Plan in der Datei ist unvollständig');
  const sessions = (data.sessions as Session[]).filter((s) => isObj(s) && typeof s.id === 'string' && typeof s.date === 'string' && Array.isArray(s.entries));
  return {
    app: 'liftlog',
    schema: 1,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date(0).toISOString(),
    plan,
    settings: { ...DEFAULT_SETTINGS, ...(isObj(data.settings) ? (data.settings as Partial<Settings>) : {}) },
    sessions,
    deleted: isObj(data.deleted) ? (Object.fromEntries(Object.entries(data.deleted).filter(([, v]) => typeof v === 'string')) as Record<string, string>) : {},
  };
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * CSV: Datum;Einheit;Übung;Satz;kg;Wdh.;Gesamt kg (Semikolon für Excel de-CH, Punkt als Dezimaltrenner).
 * kg wie eingetragen (bei Maschinen mit Grundgewicht nur die Scheiben), Gesamt kg mit Grundgewicht.
 */
export function toCsv(plan: Plan, sessions: Session[]): string {
  const exById = new Map(plan.exercises.map((e) => [e.id, e]));
  const wName = (s: Session) => plan.workouts.find((w) => w.id === s.workoutId)?.name ?? s.workoutName ?? s.workoutId;
  const rows = [['Datum', 'Einheit', 'Übung', 'Satz', 'kg', 'Wdh.', 'Gesamt kg']];
  for (const s of sortSessionsDesc(sessions).reverse()) {
    for (const e of s.entries) {
      const ex = exById.get(e.exerciseId);
      const base = entryBaseKg(e, ex);
      e.sets.forEach((set, i) => {
        const kg = set.kg == null ? '' : String(set.kg);
        const total = set.kg == null ? '' : String(Math.round((set.kg + base) * 100) / 100);
        rows.push([s.date, wName(s), ex?.name ?? e.exerciseId, String(i + 1), kg, String(set.reps), total]);
      });
    }
  }
  return '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

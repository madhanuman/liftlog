import type { BackupFile, Plan, Session, Settings } from '../types';
import { DEFAULT_SETTINGS } from '../types';
import { sortSessionsDesc } from './sessions';

export function buildBackup(plan: Plan, settings: Settings, sessions: Session[], updatedAt: string): BackupFile {
  return {
    app: 'liftlog',
    schema: 1,
    updatedAt,
    plan,
    settings,
    sessions: sortSessionsDesc(sessions).reverse(),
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
  };
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV: Datum;Einheit;Übung;Satz;kg;Wdh. (Semikolon für Excel de-CH, Punkt als Dezimaltrenner) */
export function toCsv(plan: Plan, sessions: Session[]): string {
  const exName = (id: string) => plan.exercises.find((e) => e.id === id)?.name ?? id;
  const wName = (s: Session) => plan.workouts.find((w) => w.id === s.workoutId)?.name ?? s.workoutName ?? s.workoutId;
  const rows = [['Datum', 'Einheit', 'Übung', 'Satz', 'kg', 'Wdh.']];
  for (const s of sortSessionsDesc(sessions).reverse()) {
    for (const e of s.entries) {
      e.sets.forEach((set, i) => {
        rows.push([s.date, wName(s), exName(e.exerciseId), String(i + 1), set.kg == null ? '' : String(set.kg), String(set.reps)]);
      });
    }
  }
  return '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

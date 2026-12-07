// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { kv, sessionsDb } from '../data/db';
import { discardWorkout, endDeload, finishWorkout, getState, logSet, rescueBackup, savePlan, setupFresh, snoozeDeload, startDeload, startWorkout, updateSettings } from './store';
import { addDays, localDate } from '../lib/format';
import type { Plan, Session } from '../types';

const plan: Plan = { version: 1, cycle: ['a'], finishImage: null, exercises: [], workouts: [{ id: 'a', name: 'A', kind: 'custom', image: null, optionalInCycle: false, items: [] }] };
const session: Session = { id: 's1', date: '2026-12-02', workoutId: 'a', entries: [{ exerciseId: 'latzug', sets: [{ kg: 28.5, reps: 10 }] }] };

describe('Notfall-Export', () => {
  it('liest Plan und Einheiten direkt aus der Datenbank, auch ohne gestarteten Store', async () => {
    await kv.set('plan', plan);
    await kv.set('deleted', { alt: '2026-12-01T00:00:00.000Z' });
    await sessionsDb.put(session);
    const file = await rescueBackup();
    expect(file.plan.cycle).toEqual(['a']);
    expect(file.sessions.map((s) => s.id)).toEqual(['s1']);
    expect(file.deleted).toEqual({ alt: '2026-12-01T00:00:00.000Z' });
  });
});

describe('leichte Woche', () => {
  it('Training startet mit halben Sätzen, solange die leichte Woche läuft', async () => {
    await setupFresh();
    await updateSettings({ keepAwake: false }); // jsdom kann kein Video abspielen
    await startDeload();
    await startWorkout('ganzkoerper-a');
    expect(getState().active?.deload).toBe(true);
    expect(getState().active?.items[0].sets).toBe(1); // 2 Sätze im Plan → 1
    await discardWorkout();
    await endDeload();
    expect(getState().settings.deloadUntil).toBeNull();
    await startWorkout('ganzkoerper-a');
    expect(getState().active?.deload).toBeUndefined();
    expect(getState().active?.items[0].sets).toBe(2);
    await discardWorkout();
  });
  it('«Später»: eine Woche Ruhe ab heute', async () => {
    await snoozeDeload();
    expect(getState().settings.deloadSnoozeUntil).toBe(addDays(localDate(), 7));
  });
});

describe('Grundgewicht', () => {
  it('beim Speichern hält die Einheit das Grundgewicht der Maschine fest', async () => {
    await setupFresh();
    await updateSettings({ keepAwake: false });
    const p = getState().plan;
    await savePlan({ ...p, exercises: p.exercises.map((e) => (e.id === 'iso-lateral-druecken' ? { ...e, baseKg: 8 } : e)) });
    await startWorkout('ganzkoerper-a');
    await logSet({ kg: 40, reps: 8 });
    await finishWorkout();
    const saved = getState().sessions.find((x) => x.id === getState().finish?.sessionId)!;
    expect(saved.entries.find((e) => e.exerciseId === 'iso-lateral-druecken')).toMatchObject({ baseKg: 8, sets: [{ kg: 40, reps: 8 }] });
  });
});

describe('Gerätebezogene Schalter', () => {
  it('«Mitteilung bei Pausenende» löst kein eigenes Backup aus, die Standardpause schon', async () => {
    await setupFresh();
    const before = getState().updatedAt;
    await new Promise((r) => setTimeout(r, 5));
    await updateSettings({ restPush: true });
    expect(getState().settings.restPush).toBe(true);
    expect(getState().updatedAt).toBe(before);
    await updateSettings({ defaultRestSec: 150 });
    expect(getState().updatedAt).not.toBe(before);
  });
});

// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { kv, sessionsDb } from '../data/db';
import { discardWorkout, endDeload, getState, rescueBackup, setupFresh, snoozeDeload, startDeload, startWorkout, updateSettings } from './store';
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
    expect(getState().active?.items[0].sets).toBe(2);
    await discardWorkout();
    await endDeload();
    expect(getState().settings.deloadUntil).toBeNull();
    await startWorkout('ganzkoerper-a');
    expect(getState().active?.deload).toBeUndefined();
    expect(getState().active?.items[0].sets).toBe(3);
    await discardWorkout();
  });
  it('«Später»: eine Woche Ruhe ab heute', async () => {
    await snoozeDeload();
    expect(getState().settings.deloadSnoozeUntil).toBe(addDays(localDate(), 7));
  });
});

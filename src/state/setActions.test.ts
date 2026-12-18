// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { kv, sessionsDb } from '../data/db';
import { weightRecord } from '../lib/records';
import { currentPair, splitSuperset, startSession, completeSet, detectChanges } from '../lib/active';
import {
  confirmFinish,
  discardWorkout,
  getState,
  logSet,
  restEnd,
  savePlan,
  setupFresh,
  splitCurrentPair,
  startWorkout,
  undoLastSet,
  updateSettings,
} from './store';
import type { Plan, Session } from '../types';

// Synthetische Übungspaare, unabhängig von den Katalogdaten und vom Verlauf.
function fixture(): Plan {
  const ids = ['alpha', 'beta'];
  return {
    version: 1,
    cycle: ['demo'],
    finishImage: null,
    exercises: ids.map((id) => ({ id, name: id, muscle: 'Test', image: null, stepKg: 1, bodyweight: false })),
    workouts: [
      {
        id: 'demo',
        name: 'Demo',
        kind: 'custom',
        image: null,
        optionalInCycle: false,
        items: ids.map((exerciseId, i) => ({
          exerciseId,
          sets: 2,
          repMin: 1,
          repMax: 4,
          startKg: null,
          restSec: null,
          optional: false,
          supersetWithNext: i === 0,
        })),
      },
    ],
  };
}
beforeEach(async () => {
  await setupFresh();
  await updateSettings({ keepAwake: false, autoRest: true });
  await savePlan(fixture());
});

it('trennt die Übung vor und nach dem letzten Satz des ersten Partners', () => {
  const p = fixture();
  const w = p.workouts[0];
  const start = startSession(w, p, [], 0, '2030-01-01');
  const split = splitSuperset(start);
  expect(currentPair(split)).toBeNull();
  expect(currentPair(start)).not.toBeNull();
  expect(detectChanges(split, w)).toEqual([]);
  const single = startSession({ ...w, items: w.items.map((it) => ({ ...it, sets: 1 })) }, p, [], 0, '2030-01-01');
  const switched = completeSet(single, { kg: null, reps: 1 }, 30).session;
  expect(splitSuperset(switched).current).toBe(switched.current);
});

it('meldet nur neue Höchstwerte im selben Gym und vergleicht das Gesamtgewicht', () => {
  const p = fixture();
  p.exercises[0].baseKg = 1;
  const active = startSession(p.workouts[0], p, [], 0, '2030-01-02');
  const old: Session = { id: 'old', date: '2030-01-01', workoutId: 'demo', entries: [{ exerciseId: 'alpha', baseKg: 2, sets: [{ kg: 1, reps: 1 }] }] };
  const set = { kg: 3, reps: 1 };
  const history = [old, { ...old, id: 'elsewhere', gymId: 'other', entries: [{ exerciseId: 'alpha', sets: [{ kg: 9, reps: 1 }] }] }];
  expect(weightRecord(active, set, [], p)).toBeUndefined();
  expect(weightRecord(active, { ...set, kg: 2 }, history, p)).toBeUndefined();
  expect(weightRecord(active, { ...set, excluded: true }, history, p)).toBeUndefined();
  expect(weightRecord({ ...active, deload: true }, set, history, p)).toBeUndefined();
  expect(weightRecord(active, set, history, p)).toBe(4);
  expect(weightRecord(completeSet(active, set, 30).session, set, history, p)).toBeUndefined();
});
describe('Satz rückgängig', () => {
  const set = { kg: 1, reps: 2 };
  it('stellt den Satz inklusive Entwurf wieder her und verwirft das Angebot beim Trennen', async () => {
    await startWorkout('demo');
    await logSet(set);
    await undoLastSet(getState().active!.undo!.until);
    expect(getState().active).toMatchObject({ current: 'k0', rest: null, restoredDraft: set });
    await logSet(set);
    const deadline = getState().active!.undo!.until;
    expect(await splitCurrentPair('k1')).toBe(true);
    await undoLastSet(deadline);
    expect(getState().active!.items[0]).toMatchObject({ pairKey: null, logged: [set] });
    expect(getState().active!.rest).toBeTruthy();
    await restEnd();
    await discardWorkout();
  });
  it('verweigert einen abgelaufenen Rücksprung und behält die Pausenzeit', async () => {
    await startWorkout('demo');
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1900000000000);
    try {
      await logSet(set);
      await logSet(set);
      const until = getState().active!.undo!.until;
      expect(until).toBe(Date.now() + 8000);
      clock.mockReturnValue(until);
      await undoLastSet(until);
      expect(getState().active!.items[1].logged).toHaveLength(1);
      await restEnd();
      expect(getState().active!.restMs).toBe(8000);
    } finally {
      clock.mockRestore();
      await discardWorkout();
    }
  });
  it('öffnet den letzten Satz erneut und sichert genau einen korrigierten Abschluss', async () => {
    const p = getState().plan;
    const w = p.workouts[0];
    const count = getState().sessions.length;
    await savePlan({ ...p, workouts: [{ ...w, items: [{ ...w.items[0], sets: 1, supersetWithNext: false }] }] });
    await startWorkout(w.id);
    await logSet(set);
    const f = getState().finish!;
    await undoLastSet(f.undo!.until);
    expect(await kv.get('finish')).toBeUndefined();
    expect(await kv.get('active')).toMatchObject({ restoredDraft: set, current: 'k0' });
    expect((await sessionsDb.all()).length).toBe(count);
    expect(getState().deleted[f.sessionId]).toBeTruthy();
    await logSet({ ...set, reps: 3 });
    expect(getState().finish!.sessionId).not.toBe(f.sessionId);
    const sessions = await sessionsDb.all();
    expect(sessions).toHaveLength(count + 1);
    expect(sessions.find((s) => s.id === getState().finish!.sessionId)?.entries[0].sets[0].reps).toBe(3);
    await confirmFinish();
  });
});

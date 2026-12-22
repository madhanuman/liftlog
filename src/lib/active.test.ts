import { describe, expect, it } from 'vitest';
import {
  adjustRest, applyChanges, completeSet, currentItem, detectChanges, moveToEnd, reorder, replaceItem,
  restLeftMs, restoreItem, skipItem, startRest, startSession, toSession, toggleRestPause, type ActiveSession,
} from './active';
import seedPlan from '../../docs/seed/plan.json';
import seedHistory from '../../docs/seed/history.json';
import type { Plan, Session } from '../types';

const plan = seedPlan as unknown as Plan;
const history = (seedHistory as { sessions: Session[] }).sessions.map((s, i) => ({ ...s, id: `seed-${i}` }));
const w = (id: string) => plan.workouts.find((x) => x.id === id)!;
const ex = (id: string) => plan.exercises.find((x) => x.id === id)!;

function doSet(s: ActiveSession, reps = 10) {
  const cur = currentItem(s)!;
  return completeSet(s, { kg: cur.targets[cur.logged.length]?.kg ?? null, reps }, 120);
}

describe('startSession', () => {
  it('füllt Vorwerte aus der Historie (Latzug halten: 28.5 kg, 10/10/9)', () => {
    const s = startSession(w('torso-a'), plan, history, 0, '2026-12-03');
    const latzug = s.items[1];
    expect(latzug.exerciseId).toBe('latzug');
    expect(latzug.trend).toBe('hold');
    expect(latzug.targets).toEqual([{ kg: 28.5, reps: 10 }, { kg: 28.5, reps: 10 }, { kg: 28.5, reps: 9 }]);
    const presse = s.items[2];
    expect(presse.trend).toBe('down');
    expect(presse.targets[0].kg).toBe(62.5);
    const rudern = s.items[3];
    expect(rudern.trend).toBe('new');
    expect(rudern.targets[0]).toEqual({ kg: 90, reps: 8 });
  });
});

describe('startSession nach langer Pause', () => {
  it('3 Wochen ohne Training: Vorwerte rund 10 % leichter (Iso-Lateral 60 → 55 kg)', () => {
    const s = startSession(w('torso-a'), plan, history, 0, '2026-12-23');
    expect(s.items[0].trend).toBe('down');
    expect(s.items[0].targets[0]).toEqual({ kg: 55, reps: 6 });
  });
  it('Ersetzen nutzt das Datum der Einheit ebenfalls', () => {
    const s = startSession(w('torso-a'), plan, history, 0, '2026-12-23');
    const r = replaceItem(s, s.items[2].key, ex('iso-lateral-druecken'), history);
    expect(r.items[2].targets[0].kg).toBe(55);
  });
});

describe('startSession in der leichten Woche', () => {
  const light = () => startSession(w('torso-a'), plan, history, 0, '2026-12-03', { deload: true });
  it('halbe Sätze, nie schwerer als zuletzt, Ziel repMin', () => {
    const s = light();
    expect(s.deload).toBe(true);
    expect(s.items.map((x) => x.sets)).toEqual([2, 2, 2, 2, 2, 2]);
    expect(s.items[1].targets).toEqual([{ kg: 28.5, reps: 8 }, { kg: 28.5, reps: 8 }]);
    expect(s.items[2].targets).toEqual([{ kg: 62.5, reps: 8 }, { kg: 62.5, reps: 8 }]);
    expect(s.items[3].targets).toEqual([{ kg: 90, reps: 8 }, { kg: 90, reps: 8 }]);
  });
  it('die Einheit merkt sich die leichte Woche', () => {
    expect(toSession(doSet(light(), 8).session, 1000).deload).toBe(true);
    expect(toSession(doSet(startSession(w('torso-a'), plan, history, 0, '2026-12-03'), 8).session, 1000).deload).toBeUndefined();
  });
  it('Ersetzen halbiert die Sätze nicht nochmals', () => {
    const s = light();
    const r = replaceItem(s, s.items[2].key, ex('iso-lateral-druecken'), history);
    expect(r.items[2].sets).toBe(2);
    expect(r.items[2].targets).toEqual([{ kg: 60, reps: 8 }, { kg: 60, reps: 8 }]);
  });
});

describe('Ablauf mit Pausen und Supersatz', () => {
  it('normale Übung: Pause = restSec, nach dem letzten Satz zur nächsten Übung', () => {
    let s = startSession(w('torso-a'), plan, [], 0, 'd');
    let r = doSet(s);
    expect(r.restSec).toBe(180);
    expect(r.session.current).toBe('k0');
    s = doSet(r.session).session;
    r = doSet(s);
    expect(r.session.current).toBe('k1');
    expect(r.restSec).toBe(180);
  });

  it('Supersatz: nach der ersten keine Pause, Pause der zweiten gilt für das Paar', () => {
    let s = startSession(w('torso-a'), plan, [], 0, 'd');
    s = { ...s, current: 'k4' };
    const order: [string, number][] = [];
    for (let i = 0; i < 6; i++) {
      const r = doSet(s);
      order.push([s.current!, r.restSec]);
      s = r.session;
    }
    expect(order).toEqual([['k4', 0], ['k5', 75], ['k4', 0], ['k5', 75], ['k4', 0], ['k5', 75]]);
  });

  it('Supersatz mit ungleicher Satzzahl macht mit der übrigen Übung weiter', () => {
    const custom = { ...w('limbs-a'), items: [{ ...w('limbs-a').items[0], sets: 3 }, { ...w('limbs-a').items[1], sets: 2 }] };
    let s = startSession(custom, plan, [], 0, 'd');
    const seq: string[] = [];
    let finished = false;
    while (!finished) {
      seq.push(s.current!);
      const r = doSet(s);
      s = r.session;
      finished = r.finished;
    }
    expect(seq).toEqual(['k0', 'k1', 'k0', 'k1', 'k0']);
  });

  it('letzter Satz beendet die Einheit', () => {
    const one = { ...w('torso-a'), items: [{ ...w('torso-a').items[0], sets: 1 }] };
    const r = doSet(startSession(one, plan, [], 0, 'd'));
    expect(r.finished).toBe(true);
    expect(r.session.current).toBeNull();
  });
});

describe('Überspringen, Später, Reihenfolge, Ersetzen', () => {
  it('Überspringen springt zur nächsten offenen Übung', () => {
    const s = startSession(w('torso-a'), plan, [], 0, 'd');
    const r = skipItem(s, 'k0');
    expect(r.session.current).toBe('k1');
    expect(r.session.items[0].status).toBe('skipped');
  });

  it('Später machen schiebt ans Ende', () => {
    const s = moveToEnd(startSession(w('torso-a'), plan, [], 0, 'd'), 'k0');
    expect(s.items.map((x) => x.key)).toEqual(['k1', 'k2', 'k3', 'k4', 'k5', 'k0']);
    expect(s.current).toBe('k1');
  });

  it('Später geht auch, wenn nur noch die Beine offen sind', () => {
    const legs = { ...plan, exercises: plan.exercises.map((e) => ({ ...e, muscle: e.id === w('torso-a').items[5].exerciseId ? 'Quadrizeps' : 'Brust' })) };
    let s = startSession(w('torso-a'), legs, [], 0, 'd');
    expect(moveToEnd(s, 'k0', legs).items.map((x) => x.key)).toEqual(['k1', 'k2', 'k3', 'k4', 'k0', 'k5']);
    for (const k of ['k0', 'k1', 'k2', 'k3']) s = skipItem(s, k).session;
    s = moveToEnd(s, 'k4', legs);
    expect(s.current).toBe('k5');
    expect(s.items.map((x) => x.key).slice(-2)).toEqual(['k5', 'k4']);
  });

  it('Später behält geloggte Sätze und kommt am Schluss zurück', () => {
    let s = doSet(startSession(w('torso-a'), plan, [], 0, 'd')).session;
    s = moveToEnd(s, 'k0', plan);
    for (const k of ['k1', 'k2', 'k3', 'k4', 'k5']) s = skipItem(s, k).session;
    expect(s.current).toBe('k0');
    expect(currentItem(s)!.logged).toHaveLength(1);
  });

  it('Zurückholen stellt eine übersprungene Übung hinten an, die laufende bleibt', () => {
    let s = skipItem(startSession(w('torso-a'), plan, [], 0, 'd'), 'k0').session;
    s = restoreItem(s, 'k0', plan);
    expect(s.current).toBe('k1');
    expect(s.items.at(-1)).toMatchObject({ key: 'k0', status: 'todo' });
    expect(toSession(s, 1000).entries).toEqual([]);
  });

  it('Zurückholen geht auch nach einem abgebrochenen Satz, aber nicht bei Erledigtem', () => {
    let s = skipItem(doSet(startSession(w('torso-a'), plan, [], 0, 'd')).session, 'k0').session;
    expect(s.items[0].status).toBe('done');
    s = restoreItem(s, 'k0', plan);
    expect(s.items.at(-1)).toMatchObject({ key: 'k0', status: 'todo' });
    expect(s.items.at(-1)!.logged).toHaveLength(1);
    let done = startSession(w('torso-a'), plan, [], 0, 'd');
    while (done.current === 'k0') done = doSet(done).session;
    expect(restoreItem(done, 'k0', plan)).toBe(done);
  });

  it('Reihenfolge: fixierte bleiben, offene werden neu sortiert', () => {
    let s = startSession(w('torso-a'), plan, [], 0, 'd');
    s = skipItem(s, 'k0').session; // k0 fixiert, k1 läuft
    const r = reorder(s, ['k5', 'k2', 'k3', 'k4']);
    expect(r.items.map((x) => x.key)).toEqual(['k0', 'k1', 'k5', 'k2', 'k3', 'k4']);
    expect(reorder(s, ['k5', 'k2'])).toBe(s);
  });

  it('Ersetzen ohne geloggte Sätze tauscht die Übung', () => {
    const s = replaceItem(startSession(w('torso-a'), plan, history, 0, 'd'), 'k1', ex('einarmiger-latzug'), history);
    expect(s.items[1].exerciseId).toBe('einarmiger-latzug');
    expect(s.items[1].planExerciseId).toBe('latzug');
    expect(s.items[1].targets).toHaveLength(3);
  });

  it('Ersetzen übernimmt den eigenen Wiederholungsbereich aus dem Plan', () => {
    const s0 = startSession(w('torso-a'), plan, history, 0, 'd');
    const s = replaceItem(s0, 'k1', ex('einarmiger-latzug'), history, { repMin: 6, repMax: 10 });
    expect(s.items[1]).toMatchObject({ repMin: 6, repMax: 10 });
    expect(replaceItem(s0, 'k1', ex('einarmiger-latzug'), history).items[1]).toMatchObject({ repMin: s0.items[1].repMin, repMax: s0.items[1].repMax });
  });

  it('Ersetzen nach geloggten Sätzen behält diese bei der alten Übung', () => {
    let s = startSession(w('torso-a'), plan, [], 0, 'd');
    s = doSet(s).session; // k0: 1 Satz
    s = replaceItem(s, 'k0', ex('flachbank-kurzhantel'), []);
    expect(s.items[0]).toMatchObject({ exerciseId: 'iso-lateral-druecken', status: 'done', sets: 1 });
    expect(s.items[1]).toMatchObject({ exerciseId: 'flachbank-kurzhantel', sets: 2, slot: 0 });
    expect(s.current).toBe(s.items[1].key);
  });
});

describe('Abschluss: Änderungen erkennen und übernehmen', () => {
  it('erkennt Ersetzt, Übersprungen und Reihenfolge', () => {
    let s = startSession(w('torso-a'), plan, [], 0, 'd');
    s = replaceItem(s, 'k1', ex('einarmiger-latzug'), []);
    s = skipItem(s, 'k0').session;
    s = moveToEnd(s, 'k2');
    const c = detectChanges(s, w('torso-a'));
    expect(c.map((x) => x.kind).sort()).toEqual(['order', 'replace', 'skip']);
  });

  it('optionale Übungen übersprungen = keine Änderung', () => {
    let s = startSession(w('limbs-a'), plan, [], 0, 'd');
    s = skipItem(s, 'k8').session;
    expect(detectChanges(s, w('limbs-a'))).toEqual([]);
  });

  it('übernimmt nur gewählte Änderungen und repariert Supersätze', () => {
    const torso = w('torso-a');
    const out = applyChanges(torso, [
      { id: 'r', kind: 'replace', slot: 1, from: 'latzug', to: 'einarmiger-latzug' },
      { id: 'o', kind: 'order', order: [0, 1, 2, 3, 5, 4] },
    ], 120);
    expect(out.items.map((x) => x.exerciseId)).toEqual([
      'iso-lateral-druecken', 'einarmiger-latzug', 'schraege-brustpresse', 'brustgestuetztes-rudern', 'reverse-pec-deck', 'kabel-seitheben',
    ]);
    const seit = out.items[5];
    expect(seit.supersetWithNext).toBe(false);
    expect(seit.restSec).toBe(75);
    const removed = applyChanges(torso, [{ id: 's', kind: 'skip', slot: 0, exerciseId: 'iso-lateral-druecken' }], 120);
    expect(removed.items).toHaveLength(5);
  });

  it('toSession speichert Sätze, Übersprungenes und Teil-Einheit', () => {
    let s = startSession(w('torso-a'), plan, [], 1000, '2026-12-03');
    s = doSet(s, 8).session;
    s = skipItem(s, 'k1').session;
    const out = toSession(s, 61000);
    expect(out.durationSec).toBe(60);
    expect(out.partial).toBe(true);
    expect(out.plannedCount).toBe(6);
    expect(out.entries).toEqual([
      { exerciseId: 'iso-lateral-druecken', sets: [{ kg: 60, reps: 8 }], plannedSets: 3, repMin: 6, repMax: 8 },
      { exerciseId: 'latzug', sets: [], skipped: true, plannedSets: 3, repMin: 8, repMax: 10 },
    ]);
  });
});

describe('Pausentimer mit Zeitstempel', () => {
  it('rechnet mit endsAt, Pause und ±15', () => {
    let r = startRest(0, 150);
    expect(restLeftMs(r, 30_000)).toBe(120_000);
    r = toggleRestPause(r, 30_000);
    expect(restLeftMs(r, 90_000)).toBe(120_000);
    r = adjustRest(r, 15, 90_000);
    expect(restLeftMs(r, 90_000)).toBe(135_000);
    r = toggleRestPause(r, 100_000);
    expect(restLeftMs(r, 110_000)).toBe(125_000);
    r = adjustRest(r, -15, 110_000);
    expect(restLeftMs(r, 110_000)).toBe(110_000);
    expect(restLeftMs(r, 10_000_000)).toBe(0);
    expect(r.durationSec).toBe(150);
  });
});

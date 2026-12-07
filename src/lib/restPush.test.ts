import { describe, expect, it } from 'vitest';
import { adjustRest, completeSet, currentItem, startRest, startSession, toggleRestPause, type ActiveSession } from './active';
import { createRestPushSync, PUSH_GRACE_MS, REMINDER_MS, restMessages, type PushMessage } from './restPush';
import { fmtKg, shortName } from './format';
import seedPlan from '../../docs/seed/plan.json';
import seedHistory from '../../docs/seed/history.json';
import type { Plan, Session } from '../types';

const plan = seedPlan as unknown as Plan;
const history = (seedHistory as { sessions: Session[] }).sessions.map((s, i) => ({ ...s, id: `seed-${i}` }));
const exName = (id: string) => shortName(plan.exercises.find((x) => x.id === id));
const T = 1_800_000_000_000;

/** Torso A, erster Satz erledigt, Pause ab `at` */
function afterFirstSet(at = T, sec = 180): ActiveSession {
  const s = startSession(plan.workouts.find((w) => w.id === 'torso-a')!, plan, history, at - 60_000, '2026-12-03');
  const cur = currentItem(s)!;
  const r = completeSet(s, { kg: cur.targets[0].kg, reps: 7 }, 180);
  return { ...r.session, rest: startRest(at, sec) };
}

describe('Text der Mitteilung', () => {
  it('nennt den nächsten Satz mit Gewicht und Wiederholungen, Erinnerung 1 Min nach Pausenende', () => {
    const s = afterFirstSet();
    const it = currentItem(s)!;
    const body = `${exName(it.exerciseId)}, Satz 2 von ${it.sets} · ${fmtKg(it.logged[0].kg)} kg × ${it.targets[1].reps}`;
    expect(restMessages(s, plan)).toEqual<PushMessage[]>([
      { at: T + 180_000 + PUSH_GRACE_MS, title: 'Pause vorbei', body, tag: 'pause-ende' },
      { at: T + 180_000 + REMINDER_MS, title: 'Pause 1 Min überzogen', body, tag: 'pause-erinnerung' },
    ]);
  });

  it('nach dem letzten Satz einer Übung kommt die nächste Übung mit Satz 1', () => {
    let s = afterFirstSet();
    const first = currentItem(s)!;
    for (let i = 1; i < first.sets; i++) {
      const cur = currentItem(s)!;
      s = completeSet(s, { kg: cur.targets[i].kg, reps: 7 }, 180).session;
    }
    s = { ...s, rest: startRest(T, 180) };
    const next = currentItem(s)!;
    expect(next.key).not.toBe(first.key);
    const [m] = restMessages(s, plan)!;
    expect(m.body).toBe(`${exName(next.exerciseId)}, Satz 1 von ${next.sets} · ${fmtKg(next.targets[0].kg)} kg × ${next.targets[0].reps}`);
  });

  it('ohne Gewicht nur Wiederholungen', () => {
    const s = afterFirstSet();
    const it = currentItem(s)!;
    const bw = { ...s, items: s.items.map((x) => (x.key === it.key ? { ...x, logged: x.logged.map((l) => ({ ...l, kg: null })), targets: x.targets.map((t) => ({ ...t, kg: null })) } : x)) };
    expect(restMessages(bw, plan)![0].body).toBe(`${exName(it.exerciseId)}, Satz 2 von ${it.sets} · ${it.targets[1].reps} Wdh.`);
  });

  it('keine Mitteilung ohne Pause oder bei angehaltener Pause', () => {
    const s = afterFirstSet();
    expect(restMessages({ ...s, rest: null }, plan)).toBeNull();
    expect(restMessages({ ...s, rest: toggleRestPause(s.rest!, T + 1000) }, plan)).toBeNull();
  });
});

function harness() {
  const calls: string[] = [];
  const env = { visible: true, enabled: true, now: T };
  const sync = createRestPushSync({
    schedule: async (m) => void calls.push(`plan +${(m[0].at - PUSH_GRACE_MS - T) / 1000}`),
    cancel: async () => void calls.push('absagen'),
    visible: () => env.visible,
    enabled: () => env.enabled,
    now: () => env.now,
  });
  return { sync, calls, env };
}

describe('Planen und Absagen', () => {
  it('plant einmal pro Pause und neu, wenn sich das Ende verschiebt', () => {
    const h = harness();
    const s = afterFirstSet();
    h.sync(s, plan);
    h.sync({ ...s }, plan);
    expect(h.calls).toEqual(['plan +180']);
    h.sync({ ...s, rest: adjustRest(s.rest!, 15, T + 1000) }, plan);
    expect(h.calls).toEqual(['plan +180', 'plan +195']);
  });

  it('Pause endet in der App: absagen (die App piepst selbst)', () => {
    const h = harness();
    const s = afterFirstSet();
    h.sync(s, plan);
    h.env.now = T + 180_000;
    h.sync({ ...s, rest: null }, plan);
    expect(h.calls).toEqual(['plan +180', 'absagen']);
  });

  it('Pause endet in einer anderen App: Mitteilung bleibt, abgesagt erst beim Zurückkommen', () => {
    const h = harness();
    const s = afterFirstSet();
    h.sync(s, plan);
    h.env.visible = false;
    h.env.now = T + 180_000;
    h.sync({ ...s, rest: null }, plan);
    expect(h.calls).toEqual(['plan +180']);
    h.env.visible = true;
    h.env.now = T + 200_000;
    h.sync({ ...s, rest: null }, plan);
    h.sync({ ...s, rest: null }, plan);
    expect(h.calls).toEqual(['plan +180', 'absagen']);
  });

  it('zurück in der App während die Pause noch läuft: nichts ändern', () => {
    const h = harness();
    const s = afterFirstSet();
    h.sync(s, plan);
    h.env.visible = false;
    h.sync(s, plan);
    h.env.visible = true;
    h.env.now = T + 100_000;
    h.sync(s, plan);
    expect(h.calls).toEqual(['plan +180']);
  });

  it('Pause angehalten: absagen, fortgesetzt: neu planen', () => {
    const h = harness();
    const s = afterFirstSet();
    h.sync(s, plan);
    const p = { ...s, rest: toggleRestPause(s.rest!, T + 10_000) };
    h.env.now = T + 10_000;
    h.sync(p, plan);
    h.env.now = T + 20_000;
    h.sync({ ...s, rest: toggleRestPause(p.rest!, T + 20_000) }, plan);
    expect(h.calls).toEqual(['plan +180', 'absagen', 'plan +190']);
  });

  it('ausgeschaltet: nichts planen; Ausschalten sagt Offenes ab', () => {
    const h = harness();
    const s = afterFirstSet();
    h.env.enabled = false;
    h.sync(s, plan);
    expect(h.calls).toEqual([]);
    h.env.enabled = true;
    h.sync(s, plan);
    h.env.enabled = false;
    h.sync(s, plan);
    h.sync(s, plan);
    expect(h.calls).toEqual(['plan +180', 'absagen']);
  });

  it('frisch gestartet mit abgelaufener Pause: nicht planen, einmal absagen', () => {
    const h = harness();
    const s = afterFirstSet(T - 400_000);
    h.sync(s, plan);
    h.sync(s, plan);
    expect(h.calls).toEqual(['absagen']);
  });

  it('frisch gestartet ohne Training: einmal absagen, falls vom letzten Mal noch etwas offen ist', () => {
    const h = harness();
    h.sync(null, plan);
    h.sync(null, plan);
    expect(h.calls).toEqual(['absagen']);
  });
});

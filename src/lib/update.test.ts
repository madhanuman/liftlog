import { describe, expect, it } from 'vitest';
import { calmScreen, CHECK_GAP_MS, createUpdater, readyAction, shouldCheck, type UpdateCtx } from './update';

const ctx = (c: Partial<UpdateCtx> = {}): UpdateCtx => ({ training: false, editing: false, calm: true, hidden: false, ...c });

describe('calmScreen (Screens ohne offene Eingabe)', () => {
  it('Start, Verlauf und Einstellungen', () => {
    for (const h of ['', '#', '#/', '#/verlauf', '#/einstellungen']) expect(calmScreen(h), h).toBe(true);
  });
  it('nicht Plan-Editor, eine Einheit im Verlauf oder das Training', () => {
    for (const h of ['#/plan', '#/plan/einheit/torso-a', '#/plan/uebung/x', '#/verlauf/abc', '#/training', '#/pause', '#/abschluss']) expect(calmScreen(h), h).toBe(false);
  });
});

describe('readyAction (was tun, wenn die neue Version bereit ist)', () => {
  it('nie während eines Trainings, auch nicht im Hintergrund', () => {
    expect(readyAction(ctx({ training: true }))).toBe('after-training');
    expect(readyAction(ctx({ training: true, hidden: true }))).toBe('after-training');
  });
  it('nie, solange ein Feld aktiv oder ein Dialog offen ist: Knopf', () => {
    expect(readyAction(ctx({ editing: true }))).toBe('ask');
    expect(readyAction(ctx({ editing: true, hidden: true }))).toBe('ask');
  });
  it('auf Start, Verlauf und Einstellungen sofort', () => {
    expect(readyAction(ctx())).toBe('apply');
  });
  it('auf anderen Screens mit Knopf, im Hintergrund automatisch', () => {
    expect(readyAction(ctx({ calm: false }))).toBe('ask');
    expect(readyAction(ctx({ calm: false, hidden: true }))).toBe('apply');
  });
});

function setup(start: Partial<UpdateCtx> = {}) {
  let c = ctx(start);
  let applied = 0;
  let timers: (() => void)[] = [];
  const u = createUpdater({
    ctx: () => c,
    apply: () => void applied++,
    later: (fn) => void timers.push(fn),
  });
  return {
    u,
    applied: () => applied,
    set(p: Partial<UpdateCtx>) {
      c = { ...c, ...p };
      u.refresh();
    },
    runTimers() {
      const t = timers;
      timers = [];
      t.forEach((fn) => fn());
    },
  };
}

describe('createUpdater (Banner und Einspielen)', () => {
  it('ohne neue Version kein Banner', () => {
    const s = setup();
    s.u.refresh();
    expect(s.u.banner()).toBeNull();
  });

  it('neue Version lädt: «Update wird geladen …»', () => {
    const s = setup();
    s.u.found();
    expect(s.u.banner()).toEqual({ text: 'Update wird geladen …' });
    expect(s.applied()).toBe(0);
  });

  it('bereit auf einem ruhigen Screen: installiert sofort und zeigt das an', () => {
    const s = setup();
    s.u.found();
    s.u.ready();
    expect(s.applied()).toBe(1);
    expect(s.u.banner()).toEqual({ text: 'Update wird installiert …' });
  });

  it('installiert genau einmal', () => {
    const s = setup();
    s.u.ready();
    s.u.refresh();
    s.u.ready();
    s.u.updateNow();
    expect(s.applied()).toBe(1);
  });

  it('im Plan-Editor: Knopf, installiert beim Wechsel auf einen ruhigen Screen', () => {
    const s = setup({ calm: false });
    s.u.ready();
    expect(s.applied()).toBe(0);
    expect(s.u.banner()).toEqual({ text: 'Update bereit', button: true });
    s.set({ calm: true });
    expect(s.applied()).toBe(1);
  });

  it('Knopf «Jetzt aktualisieren» installiert sofort', () => {
    const s = setup({ calm: false });
    s.u.ready();
    s.u.updateNow();
    expect(s.applied()).toBe(1);
    expect(s.u.banner()).toEqual({ text: 'Update wird installiert …' });
  });

  it('Knopf ohne bereite Version tut nichts', () => {
    const s = setup();
    s.u.updateNow();
    expect(s.applied()).toBe(0);
  });

  it('Feld aktiv: wartet, bis es wieder frei ist', () => {
    const s = setup({ editing: true });
    s.u.ready();
    expect(s.applied()).toBe(0);
    s.set({ editing: false });
    expect(s.applied()).toBe(1);
  });

  it('im Training: kein Lade-Banner, kurzer Hinweis, nach dem Training automatisch', () => {
    const s = setup({ training: true, calm: false });
    s.u.found();
    expect(s.u.banner()).toBeNull();
    s.u.ready();
    expect(s.u.banner()).toEqual({ text: 'Update bereit · kommt nach dem Training' });
    s.runTimers();
    expect(s.u.banner()).toBeNull();
    s.set({ hidden: true });
    expect(s.applied()).toBe(0);
    s.set({ training: false, calm: true, hidden: false });
    expect(s.applied()).toBe(1);
  });

  it('Hinweis im Training nur einmal', () => {
    const s = setup({ training: true });
    s.u.ready();
    s.runTimers();
    s.set({ hidden: true });
    s.set({ hidden: false });
    s.u.ready();
    expect(s.u.banner()).toBeNull();
  });

  it('Laden fehlgeschlagen: Banner verschwindet', () => {
    const s = setup();
    s.u.found();
    s.u.failed();
    expect(s.u.banner()).toBeNull();
  });

  it('nach dem Neuladen kurz «Neue Version installiert»', () => {
    const s = setup();
    s.u.justUpdated();
    expect(s.u.banner()).toEqual({ text: 'Neue Version installiert' });
    s.runTimers();
    expect(s.u.banner()).toBeNull();
  });

  it('meldet nur echte Änderungen und gibt dasselbe Objekt zurück, solange nichts ändert', () => {
    const s = setup({ calm: false });
    let calls = 0;
    s.u.subscribe(() => void calls++);
    s.u.found();
    expect(calls).toBe(1);
    const b = s.u.banner();
    s.u.refresh();
    expect(calls).toBe(1);
    expect(s.u.banner()).toBe(b);
    s.u.ready();
    expect(calls).toBe(2);
  });
});

describe('shouldCheck (nach neuer Version schauen)', () => {
  it('beim ersten Mal und danach höchstens einmal pro Minute', () => {
    expect(shouldCheck(1_000_000, null)).toBe(true);
    expect(shouldCheck(1_000_000, 1_000_000 - CHECK_GAP_MS + 1)).toBe(false);
    expect(shouldCheck(1_000_000, 1_000_000 - CHECK_GAP_MS)).toBe(true);
  });
});

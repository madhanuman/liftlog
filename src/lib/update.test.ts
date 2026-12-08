import { describe, expect, it, vi } from 'vitest';
import { canUpdateNow, deferredUpdate } from './update';

const idle = { active: null, finish: null };

describe('canUpdateNow (neue App-Version einspielen)', () => {
  it('nie während eines Trainings, auch nicht im Hintergrund', () => {
    expect(canUpdateNow({ active: { id: 'x' }, finish: null }, '#/training', false)).toBe(false);
    expect(canUpdateNow({ active: { id: 'x' }, finish: null }, '', true)).toBe(false);
  });
  it('nicht, solange der Abschluss offen ist', () => {
    expect(canUpdateNow({ active: null, finish: { sessionId: 's' } }, '', false)).toBe(false);
  });
  it('auf Home sofort', () => {
    expect(canUpdateNow(idle, '', false)).toBe(true);
    expect(canUpdateNow(idle, '#/', false)).toBe(true);
  });
  it('auf anderen Screens erst im Hintergrund (z.B. Plan-Editor mit offener Eingabe)', () => {
    expect(canUpdateNow(idle, '#/plan/einheit/torso-a', false)).toBe(false);
    expect(canUpdateNow(idle, '#/plan/einheit/torso-a', true)).toBe(true);
  });
});

describe('deferredUpdate', () => {
  it('wartet, bis es passt, und spielt genau einmal ein', () => {
    let free = false;
    const apply = vi.fn();
    const u = deferredUpdate(() => free, apply);
    u.ready();
    u.check();
    expect(apply).not.toHaveBeenCalled();
    free = true;
    u.check();
    u.check();
    expect(apply).toHaveBeenCalledTimes(1);
  });
  it('ohne wartende Version passiert nichts', () => {
    const apply = vi.fn();
    deferredUpdate(() => true, apply).check();
    expect(apply).not.toHaveBeenCalled();
  });
  it('passt es schon beim Melden, sofort einspielen', () => {
    const apply = vi.fn();
    deferredUpdate(() => true, apply).ready();
    expect(apply).toHaveBeenCalledTimes(1);
  });
});

describe('Update-Status', () => {
  it('meldet Wechsel genau einmal', async () => {
    const { getUpdatePhase, setUpdatePhase, subscribeUpdate } = await import('./update');
    const l = vi.fn();
    const off = subscribeUpdate(l);
    setUpdatePhase('ready');
    setUpdatePhase('ready');
    expect(getUpdatePhase()).toBe('ready');
    expect(l).toHaveBeenCalledTimes(1);
    off();
    setUpdatePhase('none');
    expect(l).toHaveBeenCalledTimes(1);
  });
  it('sucht beim Zurückkehren höchstens einmal pro Minute', async () => {
    const { shouldCheck } = await import('./update');
    expect(shouldCheck(0, 30_000)).toBe(false);
    expect(shouldCheck(0, 60_000)).toBe(true);
  });
});

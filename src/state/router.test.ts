// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { go, subscribeRoute } from './router';

describe('Router', () => {
  it('meldet jeden Screen-Wechsel, auch ohne hashchange (replace)', () => {
    const fn = vi.fn();
    const off = subscribeRoute(fn);
    go('verlauf', true);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe('#/verlauf');
    off();
    go('', true);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

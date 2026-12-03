import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { go } from '../state/router';

export const TAB_PATHS = ['', 'verlauf', 'einstellungen'] as const;

const IGNORE = '.hscroll, input, textarea, select, [data-noswipe]';
const EASE = 'cubic-bezier(.2,.8,.2,1)';

/** Wischen zwischen Home, Verlauf und Einstellungen. */
export function SwipeTabs({ index, children }: { index: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const enterFrom = useRef(0);

  // neuer Tab gleitet von der Seite herein
  useLayoutEffect(() => {
    const el = ref.current;
    const dir = enterFrom.current;
    if (!el || !dir) return;
    enterFrom.current = 0;
    el.style.transition = 'none';
    el.style.transform = `translateX(${dir * 28}%)`;
    el.style.opacity = '0.4';
    void el.offsetWidth;
    el.style.transition = `transform .22s ${EASE}, opacity .22s ${EASE}`;
    el.style.transform = '';
    el.style.opacity = '';
  }, [index]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let start: { x: number; y: number; t: number } | null = null;
    let lock: 'h' | 'v' | null = null;
    let dx = 0;

    const set = (x: number, anim: boolean) => {
      el.style.transition = anim ? `transform .2s ${EASE}` : 'none';
      el.style.transform = x ? `translateX(${x}px)` : '';
    };

    const onStart = (e: TouchEvent) => {
      start = null;
      lock = null;
      dx = 0;
      if (e.touches.length !== 1) return;
      if (document.querySelector('.overlay')) return;
      if ((e.target as Element | null)?.closest?.(IGNORE)) return;
      const t = e.touches[0];
      start = { x: t.clientX, y: t.clientY, t: performance.now() };
    };

    const onMove = (e: TouchEvent) => {
      if (!start || lock === 'v') return;
      const t = e.touches[0];
      const mx = t.clientX - start.x;
      const my = t.clientY - start.y;
      if (!lock) {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
        lock = Math.abs(mx) > Math.abs(my) * 1.2 ? 'h' : 'v';
        if (lock === 'v') return;
      }
      e.preventDefault();
      dx = mx;
      const target = index + (dx < 0 ? 1 : -1);
      const free = target >= 0 && target < TAB_PATHS.length;
      set(free ? dx : dx * 0.3, false);
    };

    const onEnd = () => {
      if (!start || lock !== 'h') {
        start = null;
        return;
      }
      const dt = Math.max(1, performance.now() - start.t);
      start = null;
      const dir = dx < 0 ? 1 : -1;
      const target = index + dir;
      const fast = Math.abs(dx) > 30 && Math.abs(dx) / dt > 0.5;
      if (target < 0 || target >= TAB_PATHS.length || !(Math.abs(dx) > 70 || fast)) {
        set(0, true);
        return;
      }
      el.style.transition = `transform .15s ${EASE}, opacity .15s ${EASE}`;
      el.style.transform = `translateX(${-dir * 100}%)`;
      el.style.opacity = '0.4';
      window.setTimeout(() => {
        enterFrom.current = dir;
        go(TAB_PATHS[target], true);
      }, 140);
    };

    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  }, [index]);

  return (
    <div ref={ref} style={{ position: 'fixed', inset: 0, willChange: 'transform' }}>
      {children}
    </div>
  );
}

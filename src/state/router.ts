import { useSyncExternalStore } from 'react';

function read(): string[] {
  const h = window.location.hash.replace(/^#\/?/, '');
  return h ? h.split('/').map(decodeURIComponent) : [];
}

let current = read();
const listeners = new Set<() => void>();
window.addEventListener('hashchange', () => {
  current = read();
  listeners.forEach((fn) => fn());
});

/** Meldet jeden Screen-Wechsel (auch `go(…, true)`, das kein hashchange auslöst). */
export function subscribeRoute(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export function useRoute(): string[] {
  return useSyncExternalStore(subscribeRoute, () => current);
}

export function go(path: string, replace = false): void {
  const target = `#/${path.replace(/^\//, '')}`;
  if (window.location.hash === target) return;
  if (replace) {
    window.history.replaceState(null, '', target);
    current = read();
    listeners.forEach((fn) => fn());
  } else {
    window.location.hash = target;
  }
}

export function back(fallback = ''): void {
  if (window.history.length > 1) window.history.back();
  else go(fallback, true);
}

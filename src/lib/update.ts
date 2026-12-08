/**
 * Neue App-Version: nie mitten im Training einspielen. Auf Home sofort, auf anderen Screens erst,
 * wenn die App im Hintergrund ist (damit z.B. eine offene Eingabe im Plan-Editor nicht verloren geht).
 */
export function canUpdateNow(state: { active: unknown; finish: unknown }, hash: string, hidden: boolean): boolean {
  if (state.active || state.finish) return false;
  return hidden || hash === '' || hash === '#' || hash === '#/';
}

/** Merkt sich eine wartende Version und spielt sie genau einmal ein, sobald `idle()` stimmt. */
export function deferredUpdate(idle: () => boolean, apply: () => void): { ready: () => void; check: () => void } {
  let waiting = false;
  const check = () => {
    if (!waiting || !idle()) return;
    waiting = false;
    apply();
  };
  return {
    ready: () => {
      waiting = true;
      check();
    },
    check,
  };
}

/** Was der Nutzer vom Update sieht: lädt im Hintergrund, bereit (wartet auf ruhigen Moment), wird eingespielt. */
export type UpdatePhase = 'none' | 'loading' | 'ready' | 'applying';

let phase: UpdatePhase = 'none';
const listeners = new Set<() => void>();

export function getUpdatePhase(): UpdatePhase {
  return phase;
}

export function setUpdatePhase(p: UpdatePhase): void {
  if (p === phase) return;
  phase = p;
  listeners.forEach((l) => l());
}

export function subscribeUpdate(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Neu suchen beim Zurückkehren in die App: höchstens einmal pro Minute. */
export const CHECK_ON_RETURN_MS = 60_000;
/** Solange die App offen ist: alle 30 Min. */
export const CHECK_INTERVAL_MS = 30 * 60_000;

export function shouldCheck(lastCheck: number, now: number): boolean {
  return now - lastCheck >= CHECK_ON_RETURN_MS;
}

let applyFn: (() => void) | null = null;

export function setApplyUpdate(fn: () => void): void {
  applyFn = fn;
}

/** «Jetzt laden» im Banner. */
export function applyUpdateNow(): void {
  applyFn?.();
}

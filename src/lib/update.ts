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

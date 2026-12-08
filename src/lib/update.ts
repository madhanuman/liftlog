/**
 * Neue App-Version: sichtbar laden und automatisch einspielen, aber nie mitten im Training
 * und nie, während etwas getippt wird. Ohne Browser-APIs, damit es testbar ist; die Anbindung
 * an den Service Worker macht lib/appUpdate.ts.
 */

export interface UpdateCtx {
  /** Training läuft oder Abschluss offen */
  training: boolean;
  /** Eingabefeld aktiv, Dialog offen oder Backup läuft */
  editing: boolean;
  /** Start, Verlauf oder Einstellungen */
  calm: boolean;
  /** App im Hintergrund */
  hidden: boolean;
}

export interface Banner {
  text: string;
  /** Knopf «Jetzt aktualisieren» */
  button?: boolean;
}

/** Höchstens so oft nach einer neuen Version schauen (bei jeder Rückkehr in die App) */
export const CHECK_GAP_MS = 60_000;
const TRAINING_HINT_MS = 4000;
const DONE_HINT_MS = 3000;

export function calmScreen(hash: string): boolean {
  const h = hash.replace(/^#\/?/, '');
  return h === '' || h === 'verlauf' || h === 'einstellungen';
}

export function readyAction(c: UpdateCtx): 'apply' | 'after-training' | 'ask' {
  if (c.training) return 'after-training';
  if (c.editing) return 'ask';
  return c.calm || c.hidden ? 'apply' : 'ask';
}

export function shouldCheck(now: number, last: number | null): boolean {
  return last == null || now - last >= CHECK_GAP_MS;
}

export interface UpdaterDeps {
  ctx(): UpdateCtx;
  /** wartende Version aktivieren und neu laden */
  apply(): void;
  later(fn: () => void, ms: number): void;
}

type Phase = 'none' | 'loading' | 'ready' | 'installing';

export function createUpdater(d: UpdaterDeps) {
  let phase: Phase = 'none';
  let hint: string | null = null;
  let toldTraining = false;
  let current: Banner | null = null;
  const subs = new Set<() => void>();

  const flash = (text: string, ms: number) => {
    hint = text;
    d.later(() => {
      if (hint !== text) return;
      hint = null;
      refresh();
    }, ms);
  };

  const install = () => {
    phase = 'installing';
    d.apply();
  };

  const view = (c: UpdateCtx): Banner | null => {
    if (phase === 'installing') return { text: 'Update wird installiert …' };
    if (phase === 'ready' && readyAction(c) === 'ask') return { text: 'Update bereit', button: true };
    if (phase === 'loading' && !c.training) return { text: 'Update wird geladen …' };
    return hint ? { text: hint } : null;
  };

  function refresh() {
    const c = d.ctx();
    if (phase === 'ready') {
      const a = readyAction(c);
      if (a === 'apply') install();
      else if (a === 'after-training' && !toldTraining) {
        toldTraining = true;
        flash('Update bereit · kommt nach dem Training', TRAINING_HINT_MS);
      }
    }
    const next = view(c);
    if (next?.text === current?.text && next?.button === current?.button) return;
    current = next;
    subs.forEach((fn) => fn());
  }

  return {
    /** neue Version wird geladen */
    found() {
      if (phase === 'none') phase = 'loading';
      refresh();
    },
    /** Laden abgebrochen */
    failed() {
      if (phase === 'loading') phase = 'none';
      refresh();
    },
    /** neue Version wartet */
    ready() {
      if (phase !== 'installing') phase = 'ready';
      refresh();
    },
    /** nach jeder Änderung von Training, Screen, Fokus oder Sichtbarkeit */
    refresh,
    updateNow() {
      if (phase !== 'ready') return;
      install();
      refresh();
    },
    /** nach dem Neuladen mit der neuen Version */
    justUpdated() {
      flash('Neue Version installiert', DONE_HINT_MS);
      refresh();
    },
    banner: () => current,
    subscribe(fn: () => void): () => void {
      subs.add(fn);
      return () => void subs.delete(fn);
    },
  };
}

export type Updater = ReturnType<typeof createUpdater>;

import { useEffect, useState, type ReactNode } from 'react';
import type { SetUndo } from '../lib/active';
import { fmtKg } from '../lib/format';
import { undoLastSet } from '../state/store';

/** Während des kurzen Zeitfensters anstelle der Uhr. Keine laufenden Timer nach Ablauf. */
export function SetFeedback({ undo, children }: { undo?: SetUndo; children?: ReactNode }) {
  const until = undo?.until;
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!until || until <= Date.now()) return;
    const timer = setInterval(() => {
      refresh((x) => x + 1);
      if (Date.now() >= until) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [until]);
  const seconds = Math.ceil(((until ?? 0) - Date.now()) / 1000);
  if (!undo || seconds <= 0) return children;
  return (
    <button type="button" className="a undo-set" aria-label="Letzten Satz rückgängig machen" onClick={() => void undoLastSet(undo.until)}>
      {undo.recordKg != null && (
        <strong className="record-flash" role="status" key={undo.until}>
          ★ Gewichtsrekord · {fmtKg(undo.recordKg)} kg
        </strong>
      )}
      <span>↶ Satz rückgängig · {seconds} s</span>
    </button>
  );
}

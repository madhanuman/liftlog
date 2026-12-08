import { useSyncExternalStore } from 'react';
import { applyUpdateNow, getUpdatePhase, subscribeUpdate } from '../lib/update';
import { useApp } from '../state/store';
import { C } from '../theme';

/** Oben eingeblendet, solange eine neue Version lädt oder bereitsteht. Nie während eines Trainings. */
export function UpdateBanner() {
  const phase = useSyncExternalStore(subscribeUpdate, getUpdatePhase);
  const app = useApp();
  if (phase === 'none' || app.active || app.finish) return null;
  const text = phase === 'loading' ? 'Update wird geladen…' : phase === 'applying' ? 'Wird aktualisiert…' : 'Update verfügbar';
  return (
    <div className="update-banner" role="status">
      <span className="chip" style={{ background: C.ink, color: C.white, padding: '8px 8px 8px 16px', fontSize: 14, gap: 10 }}>
        {text}
        {phase === 'ready' ? (
          <button className="a" onClick={applyUpdateNow} style={{ background: C.lime, color: C.ink, borderRadius: 999, padding: '6px 12px', fontSize: 13, fontWeight: 700 }}>
            Jetzt laden
          </button>
        ) : (
          <span style={{ width: 8 }} />
        )}
      </span>
    </div>
  );
}

import { updateNow, useUpdateBanner } from '../lib/appUpdate';

/** Oben unter der Kopfzeile: neue Version lädt, wird installiert oder wartet auf «Jetzt aktualisieren» */
export function UpdateBanner() {
  const b = useUpdateBanner();
  if (!b) return null;
  return (
    <div className="upd" role="status">
      <span className="chip" style={b.button ? { padding: '4px 4px 4px 16px' } : undefined}>
        {b.text}
        {b.button && (
          <button type="button" onClick={updateNow}>
            Jetzt aktualisieren
          </button>
        )}
      </span>
    </div>
  );
}

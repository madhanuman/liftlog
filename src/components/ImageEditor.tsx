import { useRef, useState } from 'react';
import { Icon } from './Icon';
import { focusPos } from './Img';
import { resizeImage, storeCustomImage, useImage } from '../data/images';
import type { Focus } from '../types';
import { C } from '../theme';

interface Props {
  file: string | null;
  focus: Focus | null | undefined;
  /** Basis für eigene Bilder, z.B. «custom/latzug» */
  customBase: string;
  onChange: (file: string, focus: Focus | null) => void;
  onFocus: (focus: Focus) => void;
}

/** Bild wählen und Ausschnitt (Fokuspunkt) setzen, mit Vorschau rund und breit. */
export function ImageEditor({ file, focus, customBase, onChange, onFocus }: Props) {
  const url = useImage(file);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const f = focus ?? { x: 50, y: 30 };

  const pick = async (fl: File) => {
    setBusy(true);
    setError(null);
    try {
      const { blob, ext } = await resizeImage(fl);
      const path = `${customBase}.${ext}`;
      await storeCustomImage(path, blob);
      onChange(path, null);
    } catch {
      setError('Bild konnte nicht gelesen werden');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {url ? (
        <div style={{ borderRadius: 20, overflow: 'hidden', background: 'rgba(14,26,20,.06)', display: 'flex', justifyContent: 'center' }}>
          <span style={{ position: 'relative', display: 'inline-block', lineHeight: 0, maxWidth: '100%' }}>
            <img
              src={url}
              alt="Bild, tippen für den Ausschnitt"
              draggable={false}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                onFocus({ x: Math.round(((e.clientX - r.left) / r.width) * 100), y: Math.round(((e.clientY - r.top) / r.height) * 100) });
              }}
              style={{ display: 'block', maxWidth: '100%', maxHeight: 360, cursor: 'crosshair' }}
            />
            <span
              aria-hidden="true"
              style={{ position: 'absolute', left: `${f.x}%`, top: `${f.y}%`, width: 28, height: 28, marginLeft: -14, marginTop: -14, borderRadius: 999, border: `3px solid ${C.white}`, boxShadow: `0 0 0 2px ${C.ink}`, background: 'rgba(214,255,61,.5)', pointerEvents: 'none', boxSizing: 'border-box' }}
            />
          </span>
        </div>
      ) : (
        <div className="ph" style={{ height: 160, borderRadius: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.phText, fontSize: 13, fontWeight: 600 }}>
          {file ? 'Bild wird geladen oder fehlt (Token?)' : 'Noch kein Bild'}
        </div>
      )}
      {url && (
        <>
          <span style={{ fontSize: 12, fontWeight: 600, color: C.text3 }}>Tippe ins Bild, um den Ausschnitt zu setzen. Vorschau:</span>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <span className="im" style={{ width: 62, height: 62, borderRadius: 999, flexShrink: 0, backgroundImage: `url(${url})`, backgroundPosition: focusPos(f) }} />
            <span className="im" style={{ flexGrow: 1, height: 84, borderRadius: 22, backgroundImage: `url(${url})`, backgroundPosition: focusPos(f) }} />
          </div>
        </>
      )}
      {error && <span style={{ fontSize: 13, fontWeight: 600, color: C.down }}>{error}</span>}
      <button className="btn2 g" disabled={busy} onClick={() => input.current?.click()} style={{ justifyContent: 'center', color: C.ink }}>
        <Icon name="image" size={18} />
        {busy ? 'Wird verkleinert …' : 'Eigenes Foto wählen'}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          const fl = e.target.files?.[0];
          e.target.value = '';
          if (fl) void pick(fl);
        }}
      />
    </div>
  );
}

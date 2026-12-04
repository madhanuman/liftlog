import { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import { Icon } from './Icon';
import { PrimaryButton } from './ui';
import { rescueBackup } from '../state/store';
import { shareOrDownload } from '../lib/download';
import { localDate } from '../lib/format';
import { C } from '../theme';

/** Statt weissem Bildschirm: Hinweis mit Neustart und Notfall-Export der Daten. */
export function Crash({ error }: { error: unknown }) {
  const [note, setNote] = useState<string | null>(null);
  const message = error instanceof Error ? error.message : String(error);

  const save = async () => {
    try {
      const file = await rescueBackup();
      await shareOrDownload(`liftlog-${localDate()}.json`, JSON.stringify(file, null, 1), 'application/json');
      setNote(`${file.sessions.length} Einheiten gesichert.`);
    } catch (e) {
      setNote(`Sichern nicht möglich: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <div className="screen grad55">
      <div className="scroll" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', paddingBottom: 40 }}>
        <span style={{ width: 56, height: 56, borderRadius: 999, background: C.downBg, color: C.down, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="alert" size={28} />
        </span>
        <h1 style={{ margin: '20px 0 6px', fontSize: 30, lineHeight: 1.12, fontWeight: 700, letterSpacing: -1 }}>Da ist etwas schiefgelaufen</h1>
        <p style={{ margin: '0 0 20px', fontSize: 14, fontWeight: 500, color: C.text2, lineHeight: 1.45 }}>
          Deine Daten sind auf dem Gerät gespeichert, auch ein laufendes Training. Starte die App neu. Hilft das nicht, sichere zuerst deine Daten als Datei.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <PrimaryButton icon={null} onClick={() => window.location.replace(window.location.pathname)}>
            Neu starten
          </PrimaryButton>
          <button className="btn2 g a" style={{ justifyContent: 'center', height: 52 }} onClick={() => void save()}>
            <Icon name="download" size={18} /> Daten als JSON sichern
          </button>
        </div>
        {note && <p style={{ margin: '14px 4px 0', fontSize: 13, fontWeight: 600, color: C.ink2 }}>{note}</p>}
        <p style={{ margin: '18px 4px 0', fontSize: 12, fontWeight: 500, color: C.text3, wordBreak: 'break-word' }}>Fehler: {message}</p>
      </div>
    </div>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    return this.state.error != null ? <Crash error={this.state.error} /> : this.props.children;
  }
}

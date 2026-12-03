import { useState } from 'react';
import { PrimaryButton, useConfirm } from '../components/ui';
import { TokenForm } from '../components/TokenForm';
import { setToken } from '../data/backup';
import type { ConnectResult } from '../data/connect';
import { loadBackupFile, setupFresh, updateSettings, useApp } from '../state/store';
import { fmtDateLong } from '../lib/format';
import { C } from '../theme';

export function Setup() {
  const { settings } = useApp();
  const [result, setResult] = useState<ConnectResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmNode, ask] = useConfirm();

  const fresh = async (overwrite: boolean) => {
    if (overwrite) {
      const ok = await ask({ title: 'Neu anfangen?', text: 'Das Backup auf GitHub wird beim nächsten Sichern mit dem neuen Stand überschrieben. Die alte Version bleibt in der Git-Historie.', ok: 'Neu anfangen' });
      if (!ok) return;
    }
    setBusy(true);
    await setupFresh(overwrite);
  };

  return (
    <div className="screen grad55">
      <div className="scroll" style={{ paddingBottom: 40 }}>
        <svg width="56" height="56" viewBox="0 0 512 512" aria-hidden="true" style={{ display: 'block', marginTop: 12 }}>
          <rect width="512" height="512" rx="128" fill={C.ink} />
          <rect x="112" y="276" width="76" height="124" rx="26" fill={C.text2} />
          <rect x="218" y="206" width="76" height="194" rx="26" fill={C.text2} />
          <rect x="324" y="112" width="76" height="288" rx="26" fill={C.lime} />
        </svg>
        <h1 style={{ margin: '20px 0 6px', fontSize: 30, lineHeight: 1.12, fontWeight: 700, letterSpacing: -1 }}>Willkommen bei LiftLog</h1>
        <p style={{ margin: '0 0 20px', fontSize: 14, fontWeight: 500, color: C.text2, lineHeight: 1.45 }}>
          Für Auto-Backup und Bilder braucht die App einen GitHub-Token mit Zugriff auf dein privates Repo. Er bleibt nur auf diesem Gerät.
        </p>

        {!result ? (
          <TokenForm
            initialRepo={settings.repo}
            onConnected={(token, repo, r) => {
              setToken(token, r.expires);
              if (repo !== settings.repo) void updateSettings({ repo });
              setResult(r);
            }}
          />
        ) : result.remote ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="g" style={{ borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>Backup gefunden</span>
              <span style={{ fontSize: 13, fontWeight: 500, color: C.text2 }}>
                Stand {fmtDateLong(result.remote.updatedAt.slice(0, 10))} · {result.remote.sessions.length} Einheiten
              </span>
            </div>
            <PrimaryButton icon="download" disabled={busy} onClick={() => {
              setBusy(true);
              void loadBackupFile(result.remote!, true);
            }}>
              Backup laden
            </PrimaryButton>
            <button className="btn2 g" disabled={busy} style={{ justifyContent: 'center', height: 52 }} onClick={() => void fresh(true)}>
              Neu anfangen
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="g" style={{ borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>Verbunden</span>
              <span style={{ fontSize: 13, fontWeight: 500, color: C.text2 }}>Noch kein Backup im Repo. Die App startet mit deinem Plan und dem Training vom 2. Dezember.</span>
            </div>
            <PrimaryButton disabled={busy} onClick={() => void fresh(false)}>
              Los geht&apos;s
            </PrimaryButton>
          </div>
        )}

        {!result && (
          <button className="a" disabled={busy} onClick={() => void fresh(false)} style={{ marginTop: 18, fontSize: 13, fontWeight: 600, color: C.text2, padding: '6px 4px' }}>
            Ohne Backup starten (später in den Einstellungen)
          </button>
        )}
      </div>
      {confirmNode}
    </div>
  );
}

import { useRef, useState } from 'react';
import { Nav, Sheet, SheetHead, Switch, Toast, useConfirm } from '../components/ui';
import { Icon, type IconName } from '../components/Icon';
import { TokenForm } from '../components/TokenForm';
import { go } from '../state/router';
import { backupNow, getState, loadBackupFile, resolveConflict, updateSettings, useApp } from '../state/store';
import { getToken, setToken } from '../data/backup';
import { retryFailedImages } from '../data/images';
import type { ConnectResult } from '../data/connect';
import { buildBackup, parseBackup, toCsv } from '../lib/backupFormat';
import { shareOrDownload } from '../lib/download';
import { fmtDateLong, fmtRelTime, fmtRest, localDate } from '../lib/format';
import { keepAwake } from '../lib/wakelock';
import type { Settings as S } from '../types';

function expiryLabel(exp: string | null): string {
  if (!exp) return '';
  const m = exp.match(/^(\d{4})-(\d{2})/);
  return m ? ` · gültig bis ${m[2]}/${m[1].slice(2)}` : '';
}

export function Settings() {
  const { settings, backup, sessions, plan, active } = useApp();
  const [tokenOpen, setTokenOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmNode, ask] = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const token = getToken();

  const toggles: { key: keyof S; name: string; hint: string }[] = [
    { key: 'autoRest', name: 'Pausentimer automatisch', hint: 'startet nach jedem Satz' },
    { key: 'sound', name: 'Ton & Vibration', hint: '10 s vor Ende' },
    { key: 'keepAwake', name: 'Bildschirm anlassen', hint: 'während des Trainings' },
  ];

  let title = 'Auto-Backup aktiv';
  let sub = `${settings.repo} · ${backup.lastAt ? fmtRelTime(backup.lastAt) : 'noch nie'}`;
  let icon: IconName = 'cloudCheck';
  let bad = false;
  if (backup.state === 'off') {
    title = 'Kein Backup eingerichtet';
    sub = 'Token fehlt · Daten nur auf diesem Gerät';
    icon = 'alert';
    bad = true;
  } else if (backup.state === 'pending') {
    title = backup.pending === 1 ? 'Nicht gesichert (1 Änderung)' : `Nicht gesichert (${backup.pending} Änderungen)`;
    sub = navigator.onLine ? `${settings.repo} · wird gleich gesichert` : `${settings.repo} · offline, wird nachgeholt`;
    icon = 'cloud';
  } else if (backup.state === 'saving') {
    title = 'Sichere …';
    icon = 'cloud';
  } else if (backup.state === 'error') {
    title = 'Backup-Fehler';
    sub = backup.error ?? 'Unbekannter Fehler';
    icon = 'alert';
    bad = true;
  } else if (backup.state === 'conflict') {
    title = 'Backup-Konflikt';
    sub = `GitHub-Stand vom ${backup.remoteUpdatedAt ? fmtDateLong(backup.remoteUpdatedAt.slice(0, 10)) : '?'} ist neuer als dieses Gerät`;
    icon = 'alert';
    bad = true;
  }

  const onConnected = async (tok: string, repo: string, r: ConnectResult) => {
    setToken(tok, r.expires);
    if (repo !== settings.repo) await updateSettings({ repo });
    setTokenOpen(false);
    retryFailedImages();
    if (r.remote && r.remote.updatedAt !== getState().updatedAt) {
      const load = await ask({
        title: 'Backup gefunden',
        text: `Stand ${fmtDateLong(r.remote.updatedAt.slice(0, 10))} mit ${r.remote.sessions.length} Einheiten. Laden ersetzt die Daten auf diesem Gerät (${sessions.length} Einheiten).`,
        ok: 'Backup laden',
        cancel: 'Diesen Stand behalten',
      });
      if (load) {
        await loadBackupFile(r.remote, true);
        setToast('Backup geladen');
        return;
      }
      await backupNow(true);
      setToast('Backup überschrieben');
      return;
    }
    await backupNow();
    setToast('Token gespeichert');
  };

  const conflict = async () => {
    const load = await ask({ title: 'Welchen Stand behalten?', text: 'Auf GitHub liegt ein neuerer Stand (z.B. von einem anderen Gerät).', ok: 'GitHub-Stand laden', cancel: 'Diesen Stand hochladen' });
    await resolveConflict(load ? 'remote' : 'local');
  };

  const exportCsv = () => shareOrDownload(`liftlog-${localDate()}.csv`, toCsv(plan, sessions), 'text/csv');
  const exportJson = () => shareOrDownload(`liftlog-${localDate()}.json`, JSON.stringify(buildBackup(plan, settings, sessions, getState().updatedAt), null, 1), 'application/json');

  const importJson = async (f: File) => {
    try {
      const data = parseBackup(await f.text());
      const ok = await ask({
        title: 'Daten importieren?',
        text: `Plan, Einstellungen und ${data.sessions.length} Einheiten aus «${f.name}» übernehmen. Der aktuelle Stand wird ersetzt und beim nächsten Backup überschrieben.`,
        ok: 'Importieren',
        danger: true,
      });
      if (!ok) return;
      await loadBackupFile({ ...data, updatedAt: new Date().toISOString() }, false);
      setToast('Import fertig');
    } catch (e) {
      setToast((e as Error).message);
    }
  };

  const steps = ['1.25', '2.5', '5'];
  const dataBtn = { height: 64, borderRadius: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, cursor: 'pointer', color: '#0E1A14', fontSize: 13, fontWeight: 700 } as const;

  return (
    <div className="screen grad55">
      <div className="scroll">
        <h1 style={{ margin: '0 0 16px', fontSize: 30, lineHeight: 1.1, fontWeight: 700, letterSpacing: -1 }}>Einstellungen</h1>

        <div style={{ borderRadius: 28, padding: 16, background: '#0E1A14', color: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ width: 44, height: 44, borderRadius: 999, background: bad ? '#FFE1D1' : '#D6FF3D', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Icon name={icon} sw={2.2} color={bad ? '#A33A0C' : '#0E1A14'} />
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1, minWidth: 0 }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>{title}</span>
              <span style={{ fontSize: 13, fontWeight: 500, color: '#B9C6BE' }}>{sub}</span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,.12)' }}>
            <span style={{ fontSize: 13, fontWeight: 500, color: '#B9C6BE', minWidth: 0 }}>
              {token ? `Token ••••${token.slice(-4)}${expiryLabel(backup.tokenExpires)}` : 'Kein Token'}
            </span>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              {token ? (
                <>
                  <button className="btn2" onClick={() => setTokenOpen(true)} style={{ background: 'rgba(255,255,255,.12)', color: '#FFFFFF', padding: '0 14px' }}>
                    Ändern
                  </button>
                  {backup.state === 'conflict' ? (
                    <button className="btn2" onClick={() => void conflict()} style={{ background: '#D6FF3D', color: '#0E1A14', padding: '0 14px' }}>
                      Lösen
                    </button>
                  ) : (
                    <button className="btn2" disabled={backup.state === 'saving'} onClick={() => void backupNow()} style={{ background: '#D6FF3D', color: '#0E1A14', padding: '0 14px' }}>
                      Sichern
                    </button>
                  )}
                </>
              ) : (
                <button className="btn2" onClick={() => setTokenOpen(true)} style={{ background: '#D6FF3D', color: '#0E1A14', padding: '0 14px' }}>
                  Einrichten
                </button>
              )}
            </div>
          </div>
        </div>

        <div style={{ marginTop: 18 }}>
          <p className="lbl">Training</p>
          <div className="g" style={{ borderRadius: 24, padding: '4px 14px' }}>
            {toggles.map((t, i) => (
              <div key={t.key} className="set" style={i ? { borderTop: '1px solid rgba(14,26,20,.07)' } : undefined}>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <span style={{ fontSize: 15, fontWeight: 600 }}>{t.name}</span>
                  <span style={{ fontSize: 12, fontWeight: 500, color: '#6E7D74' }}>{t.hint}</span>
                </span>
                <Switch
                  on={!!settings[t.key]}
                  label={t.name}
                  onChange={(v) => {
                    void updateSettings({ [t.key]: v } as Partial<S>);
                    if (t.key === 'keepAwake' && active) void keepAwake(v);
                  }}
                />
              </div>
            ))}
            <div className="set" style={{ borderTop: '1px solid rgba(14,26,20,.07)' }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>Standardpause</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button className="cb" onClick={() => void updateSettings({ defaultRestSec: Math.max(30, settings.defaultRestSec - 15) })} aria-label="Pause kürzer" style={{ border: 0, background: 'rgba(14,26,20,.06)' }}>
                  <Icon name="minus" size={16} sw={2.4} />
                </button>
                <span className="dot" style={{ fontSize: 22, width: 58, textAlign: 'center' }}>
                  {fmtRest(settings.defaultRestSec)}
                </span>
                <button className="cb" onClick={() => void updateSettings({ defaultRestSec: Math.min(300, settings.defaultRestSec + 15) })} aria-label="Pause länger" style={{ border: 0, background: 'rgba(14,26,20,.06)' }}>
                  <Icon name="plus" size={16} sw={2.4} />
                </button>
              </div>
            </div>
            <div className="set" style={{ borderTop: '1px solid rgba(14,26,20,.07)', paddingBottom: 6 }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>Gewichtsschritt</span>
              <div role="group" aria-label="Gewichtsschritt" style={{ display: 'flex', gap: 2, padding: 3, borderRadius: 999, background: 'rgba(14,26,20,.06)' }}>
                {steps.map((v) => {
                  const on = Number(v) === settings.defaultStepKg;
                  return (
                    <button
                      key={v}
                      aria-pressed={on}
                      onClick={() => void updateSettings({ defaultStepKg: Number(v) })}
                      style={{ height: 38, minWidth: 48, padding: '0 10px', borderRadius: 999, border: 0, fontSize: 13, fontWeight: 700, cursor: 'pointer', ...(on ? { background: '#0E1A14', color: '#FFFFFF' } : { background: 'transparent', color: '#3E4D45' }) }}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div style={{ marginTop: 18 }}>
          <p className="lbl">Daten</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            <button className="g" onClick={() => go('plan')} style={dataBtn}>
              <Icon name="pencil" size={18} />
              Plan
            </button>
            <button className="g" onClick={() => void exportCsv()} style={dataBtn}>
              <Icon name="download" size={18} />
              CSV
            </button>
            <button className="g" onClick={() => void exportJson()} style={dataBtn}>
              <Icon name="download" size={18} />
              JSON
            </button>
          </div>
          <button className="g btn2" onClick={() => fileRef.current?.click()} style={{ marginTop: 8, width: '100%', justifyContent: 'center', height: 52, borderRadius: 20, color: '#0E1A14' }}>
            <Icon name="upload" size={18} />
            JSON importieren
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void importJson(f);
            }}
          />
          <p style={{ margin: '14px 4px 0', fontSize: 12, fontWeight: 500, color: '#6E7D74', lineHeight: 1.45 }}>
            {sessions.length} {sessions.length === 1 ? 'Einheit' : 'Einheiten'} im Verlauf · {plan.workouts.length} im Plan · {plan.exercises.length} {plan.exercises.length === 1 ? 'Übung' : 'Übungen'} im Katalog
          </p>
        </div>
      </div>

      <Nav active="einstellungen" />

      {tokenOpen && (
        <Sheet label="Token" onClose={() => setTokenOpen(false)}>
          <SheetHead kicker="Backup" title={token ? 'Token ändern' : 'Backup einrichten'} onClose={() => setTokenOpen(false)} />
          <TokenForm initialRepo={settings.repo} cta="Testen und speichern" onConnected={(t, r, res) => void onConnected(t, r, res)} />
          {token && (
            <button
              className="a"
              onClick={() => {
                setToken(null);
                setTokenOpen(false);
                setToast('Token entfernt');
              }}
              style={{ fontSize: 13, fontWeight: 600, color: '#A33A0C', padding: '4px', textAlign: 'left' }}
            >
              Token von diesem Gerät entfernen
            </button>
          )}
        </Sheet>
      )}
      {confirmNode}
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}

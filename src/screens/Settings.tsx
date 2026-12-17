import { useEffect, useRef, useState } from 'react';
import { Nav, Sheet, SheetHead, Switch, Toast, useConfirm } from '../components/ui';
import { Icon, type IconName } from '../components/Icon';
import { Gyms } from '../components/Gyms';
import { TokenForm } from '../components/TokenForm';
import { go } from '../state/router';
import { backupNow, getState, loadBackupFile, updateSettings, useApp } from '../state/store';
import { getToken, setToken } from '../data/backup';
import { retryFailedImages } from '../data/images';
import type { ConnectResult } from '../data/connect';
import { buildBackup, parseBackup, toCsv } from '../lib/backupFormat';
import { shareOrDownload } from '../lib/download';
import { fmtRelTime, fmtRest, fmtStamp, localDate } from '../lib/format';
import { keepAwake } from '../lib/wakelock';
import { audioSessionSupported } from '../lib/sound';
import { currentSubscription, notificationsDenied, prefetchKey, pushConfigured, pushStatus, pushSupported, subscribePush, TEST_DELAY_MS, testPush, unsubscribePush } from '../lib/push';
import { BUILD, checkForUpdate } from '../lib/appUpdate';
import type { Settings as S } from '../types';
import { C } from '../theme';

function expiryLabel(exp: string | null): string {
  if (!exp) return '';
  const m = exp.match(/^(\d{4})-(\d{2})/);
  return m ? ` · gültig bis ${m[2]}/${m[1].slice(2)}` : '';
}

const rowSep = { borderTop: '1px solid rgba(14,26,20,.07)' } as const;

/** «Mitteilung bei Pausenende» und Test, nur wenn der Push-Server eingerichtet ist */
function RestPushRows({ onToast }: { onToast: (t: string) => void }) {
  const { settings } = useApp();
  const [hasSub, setHasSub] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const supported = pushSupported();

  useEffect(() => {
    if (!pushConfigured() || !supported) return;
    void prefetchKey();
    void currentSubscription().then((sub) => setHasSub(!!sub));
  }, [supported]);

  if (!pushConfigured()) return null;
  const denied = supported && notificationsDenied();
  const on = settings.restPush && hasSub === true;
  const hint = !supported
    ? 'nur in der App vom Home-Bildschirm (ab iOS 16.4)'
    : denied
      ? 'nicht erlaubt: iPhone-Einstellungen → Mitteilungen → LiftLog'
      : 'auch in anderen Apps · nach 1 Min nochmals';

  const toggle = async (v: boolean) => {
    if (busy) return;
    setBusy(true);
    if (!v) {
      await updateSettings({ restPush: false });
      await unsubscribePush();
      setHasSub(false);
      setBusy(false);
      return;
    }
    // subscribePush fragt sofort nach der Erlaubnis, noch im Klick
    const r = await subscribePush();
    setBusy(false);
    if (r === 'ok') {
      setHasSub(true);
      await updateSettings({ restPush: true });
      onToast('Mitteilungen an');
    } else if (r === 'denied') onToast('Mitteilungen nicht erlaubt');
    else if (r === 'unsupported') onToast('Nur in der App vom Home-Bildschirm');
    else if (r === 'offline') onToast('Push-Server nicht erreichbar');
    else onToast('Anmelden fehlgeschlagen, später nochmals versuchen');
  };

  const test = async () => {
    if (!(await testPush())) {
      onToast('Push-Server nicht erreichbar');
      return;
    }
    onToast(`Kommt in ${TEST_DELAY_MS / 1000} s · App kurz verlassen`);
    setTimeout(() => {
      void pushStatus().then((st) => {
        if (st && st.status >= 200 && st.status < 300) onToast('Test-Mitteilung verschickt');
        else onToast(st ? `Push-Fehler ${st.status}` : 'Keine Antwort vom Push-Server');
      });
    }, TEST_DELAY_MS + 4000);
  };

  return (
    <>
      <div className="set" style={rowSep}>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>Mitteilung bei Pausenende</span>
          <span style={{ fontSize: 12, fontWeight: 500, color: denied ? C.down : C.text3 }}>{hint}</span>
        </span>
        {supported && !denied && <Switch on={on} label="Mitteilung bei Pausenende" onChange={(v) => void toggle(v)} />}
      </div>
      {on && (
        <div className="set" style={rowSep}>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>Test-Mitteilung</span>
            <span style={{ fontSize: 12, fontWeight: 500, color: C.text3 }}>kommt nach {TEST_DELAY_MS / 1000} s, App kurz verlassen</span>
          </span>
          <button className="btn2" onClick={() => void test()} style={{ background: C.ink, color: C.white, padding: '0 14px' }}>
            Testen
          </button>
        </div>
      )}
    </>
  );
}

/** Version (Build-Zeit · Commit) und «Update suchen»; eine neue Version zeigt das Banner oben */
function AppVersion({ onToast }: { onToast: (t: string) => void }) {
  const [busy, setBusy] = useState(false);
  const check = async () => {
    setBusy(true);
    const r = await checkForUpdate();
    setBusy(false);
    if (r === 'latest') onToast('Du hast die neuste Version');
    else if (r === 'offline') onToast('Offline · später nochmals versuchen');
    else if (r === 'unsupported') onToast('Updates nur in der installierten App');
  };
  return (
    <div style={{ marginTop: 18 }}>
      <p className="lbl">App</p>
      <div className="g" style={{ borderRadius: 24, padding: '4px 14px' }}>
        <div className="set">
          <span style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>Version</span>
            <span style={{ fontSize: 12, fontWeight: 500, color: C.text3 }}>
              {fmtStamp(BUILD.time)} · {BUILD.sha}
            </span>
          </span>
          <button className="btn2" disabled={busy} onClick={() => void check()} style={{ background: C.ink, color: C.white, padding: '0 14px', flexShrink: 0 }}>
            Update suchen
          </button>
        </div>
      </div>
    </div>
  );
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
    ...(audioSessionSupported() ? [{ key: 'soundInSilent' as const, name: 'Ton bei Lautlos', hint: 'trotz Lautlos-Schalter · kann Musik unterbrechen' }] : []),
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
  }

  const onConnected = async (tok: string, repo: string, r: ConnectResult) => {
    setToken(tok, r.expires);
    if (repo !== settings.repo) await updateSettings({ repo });
    setTokenOpen(false);
    retryFailedImages();
    // vorhandenes Backup wird zusammengeführt: keine Einheit geht verloren
    await backupNow();
    setToast(r.remote ? 'Token gespeichert, Backup abgeglichen' : 'Token gespeichert');
  };

  const exportCsv = () => shareOrDownload(`liftlog-${localDate()}.csv`, toCsv(plan, sessions), 'text/csv');
  const exportJson = () => shareOrDownload(`liftlog-${localDate()}.json`, JSON.stringify(buildBackup(plan, settings, sessions, getState().updatedAt, getState().deleted), null, 1), 'application/json');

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
  const dataBtn = { height: 64, borderRadius: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, cursor: 'pointer', color: C.ink, fontSize: 13, fontWeight: 700 } as const;

  return (
    <div className="screen grad55">
      <div className="scroll">
        <h1 style={{ margin: '0 0 16px', fontSize: 30, lineHeight: 1.1, fontWeight: 700, letterSpacing: -1 }}>Einstellungen</h1>

        <div style={{ borderRadius: 28, padding: 16, background: C.ink, color: C.white, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ width: 44, height: 44, borderRadius: 999, background: bad ? C.downBg : C.lime, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Icon name={icon} sw={2.2} color={bad ? C.down : C.ink} />
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1, minWidth: 0 }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>{title}</span>
              <span style={{ fontSize: 13, fontWeight: 500, color: C.onDark2 }}>{sub}</span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,.12)' }}>
            <span style={{ fontSize: 13, fontWeight: 500, color: C.onDark2, minWidth: 0 }}>
              {token ? `Token ••••${token.slice(-4)}${expiryLabel(backup.tokenExpires)}` : 'Kein Token'}
            </span>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              {token ? (
                <>
                  <button className="btn2" onClick={() => setTokenOpen(true)} style={{ background: 'rgba(255,255,255,.12)', color: C.white, padding: '0 14px' }}>
                    Ändern
                  </button>
                  <button className="btn2" disabled={backup.state === 'saving'} onClick={() => void backupNow()} style={{ background: C.lime, color: C.ink, padding: '0 14px' }}>
                    Sichern
                  </button>
                </>
              ) : (
                <button className="btn2" onClick={() => setTokenOpen(true)} style={{ background: C.lime, color: C.ink, padding: '0 14px' }}>
                  Einrichten
                </button>
              )}
            </div>
          </div>
        </div>

        <div style={{ marginTop: 18 }}>
          <Gyms />
          <p className="lbl" style={{ marginTop:18 }}>Training</p>
          <div className="g" style={{ borderRadius: 24, padding: '4px 14px' }}>
            {toggles.map((t, i) => (
              <div key={t.key} className="set" style={i ? { borderTop: '1px solid rgba(14,26,20,.07)' } : undefined}>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <span style={{ fontSize: 15, fontWeight: 600 }}>{t.name}</span>
                  <span style={{ fontSize: 12, fontWeight: 500, color: C.text3 }}>{t.hint}</span>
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
            <RestPushRows onToast={setToast} />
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
                      style={{ height: 38, minWidth: 48, padding: '0 10px', borderRadius: 999, border: 0, fontSize: 13, fontWeight: 700, cursor: 'pointer', ...(on ? { background: C.ink, color: C.white } : { background: 'transparent', color: C.ink2 }) }}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          <p style={{ margin: '8px 4px 0', fontSize: 12, fontWeight: 500, color: C.text3, lineHeight: 1.4 }}>
            {pushConfigured() && pushSupported()
              ? 'Wechselst du in der Pause in eine andere App, hält iOS LiftLog an und der Ton kommt nicht. Mit «Mitteilung bei Pausenende» meldet sich LiftLog trotzdem.'
              : 'Wechselst du in der Pause in eine andere App, hält iOS LiftLog an und der Ton kommt nicht. Der Pausentimer zeigt darum «weiter um …», ein Blick auf die Uhr reicht.'}
          </p>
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
          <button className="g btn2" onClick={() => fileRef.current?.click()} style={{ marginTop: 8, width: '100%', justifyContent: 'center', height: 52, borderRadius: 20, color: C.ink }}>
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
          <p style={{ margin: '14px 4px 0', fontSize: 12, fontWeight: 500, color: C.text3, lineHeight: 1.45 }}>
            {sessions.length} {sessions.length === 1 ? 'Einheit' : 'Einheiten'} im Verlauf · {plan.workouts.length} im Plan · {plan.exercises.length} {plan.exercises.length === 1 ? 'Übung' : 'Übungen'} im Katalog
          </p>
        </div>

        <AppVersion onToast={setToast} />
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
              style={{ fontSize: 13, fontWeight: 600, color: C.down, padding: '4px', textAlign: 'left' }}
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

import { useEffect, useState } from 'react';
import { BackButton, useConfirm } from '../components/ui';
import { Icon } from '../components/Icon';
import { go } from '../state/router';
import { deleteSession, saveSession, useApp } from '../state/store';
import { exById } from '../lib/planUtil';
import { baseName, fmtDateLong, fmtDuration, fmtKg, parseKg, repRange } from '../lib/format';
import { setCount, volume } from '../lib/sessions';
import { entryBaseKg, withTotals } from '../lib/machine';
import type { Session, SetLog } from '../types';
import { C, TONE } from '../theme';

function NumInput({ value, onCommit, label, decimals }: { value: string; onCommit: (t: string) => void; label: string; decimals?: boolean }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <input
      className="numin"
      aria-label={label}
      value={v}
      inputMode={decimals ? 'decimal' : 'numeric'}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => onCommit(v)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
}

export function SessionDetail({ id }: { id: string }) {
  const { sessions, plan } = useApp();
  const s = sessions.find((x) => x.id === id);
  const [confirmNode, ask] = useConfirm();

  useEffect(() => {
    if (!s) go('verlauf', true);
  }, [s]);
  if (!s) return <div className="screen grad55" />;
  const w = plan.workouts.find((x) => x.id === s.workoutId);

  const update = (ei: number, fn: (sets: SetLog[]) => SetLog[]) => {
    const next: Session = { ...s, entries: s.entries.map((e, i) => (i === ei ? { ...e, sets: fn(e.sets), skipped: false } : e)) };
    void saveSession(next);
  };

  const remove = async () => {
    const ok = await ask({
      title: 'Einheit löschen?',
      text: 'Alle Sätze dieser Einheit werden entfernt. Im Backup bleibt die alte Version in der Git-Historie.',
      ok: 'Löschen',
      danger: true,
    });
    if (!ok) return;
    await deleteSession(s.id);
    go('verlauf', true);
  };

  return (
    <div className="screen grad55">
      <div className="scroll" style={{ paddingBottom: 60 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <BackButton onClick={() => go('verlauf', true)} />
          <span className="chip g" style={{ height: 44, boxSizing: 'border-box', padding: '0 16px', fontSize: 14 }}>
            {fmtDateLong(s.date)}
          </span>
        </div>
        <h1 style={{ margin: '22px 0 14px', fontSize: 30, lineHeight: 1.12, fontWeight: 700, letterSpacing: -1 }}>{w?.name ?? s.workoutName ?? s.workoutId}</h1>
        <div className="info-note">
          {s.short ? 'Verkürzt' : 'Komplett'} · {s.gymName ?? 'Stammgym'}
        </div>
        {s.startedAt && s.entries.some((e) => e.sets.some((x) => x.loggedAt)) ? (
          <details className="insights g" style={{ margin: '12px 0' }}>
            <summary>Trainingsverlauf · {s.restMs != null ? fmtDuration(s.restMs / 1000) + ' Pause' : 'Zeitlinie'}</summary>
            {s.restMs != null && s.durationSec != null && <p>Übungen und Wechsel · {fmtDuration(Math.max(0, s.durationSec - s.restMs / 1000))}</p>}
            {s.entries
              .flatMap((e) => e.sets.map((x, i) => ({ x, i, name: baseName(exById(plan, e.exerciseId)) })))
              .filter((v) => v.x.loggedAt)
              .sort((a, b) => a.x.loggedAt! - b.x.loggedAt!)
              .map(({ x, i, name }, n) => (
                <p key={n}>
                  {fmtDuration((x.loggedAt! - s.startedAt!) / 1000)} · {name} · Satz {i + 1}
                </p>
              ))}
          </details>
        ) : null}
        <p className="info-note">Tippe auf «Satz», um ihn von der Progression auszuschliessen. Mit «Aus» zählt er wieder.</p>
        {s.deload && (
          <div style={{ margin: '-4px 0 14px' }}>
            <span className="chip" style={TONE.hold}>
              Leichte Woche · zählt nicht für die Progression
            </span>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {[
            ['Dauer', s.durationSec ? fmtDuration(s.durationSec) : '–'],
            ['Volumen kg', String(volume(withTotals([s], plan)[0]))],
            ['Sätze', String(setCount(s))],
          ].map(([label, value]) => (
            <div key={label} className="g" style={{ borderRadius: 22, padding: 12, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: C.text2 }}>{label}</span>
              <span className="dot" style={{ fontSize: value.length > 5 ? 24 : 28 }}>
                {value}
              </span>
            </div>
          ))}
        </div>

        <p style={{ margin: '18px 4px 8px', fontSize: 12, fontWeight: 700, color: C.text2 }}>
          Sätze korrigieren · Satznummer antippen, um einen Satz von Progression und Rekorden auszunehmen.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {s.entries.map((e, ei) => {
            const ex = exById(plan, e.exerciseId);
            const base = entryBaseKg(e, ex);
            return (
              <div
                key={`${e.exerciseId}-${ei}`}
                className="g"
                style={{ borderRadius: 24, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 700 }}>{baseName(ex)}</span>
                  {e.repMin != null && e.repMax != null && (
                    <span style={{ fontSize: 12, fontWeight: 600, color: C.text3, whiteSpace: 'nowrap' }}>
                      {e.plannedSets ?? e.sets.length} × {repRange({ repMin: e.repMin, repMax: e.repMax })}
                    </span>
                  )}
                </div>
                {base > 0 && e.sets.length > 0 && (
                  <span style={{ fontSize: 12, fontWeight: 500, color: C.text3, marginTop: -6 }}>
                    kg = Scheiben, dazu {fmtKg(base)} kg Grundgewicht der Maschine
                  </span>
                )}
                {e.skipped && !e.sets.length && <span style={{ fontSize: 13, fontWeight: 500, color: C.text3 }}>übersprungen</span>}
                {e.sets.map((set, si) => (
                  <div key={si} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      className="a exclude"
                      aria-label={`${baseName(ex)} Satz ${si + 1} ${set.excluded ? 'wieder berücksichtigen' : 'von Progression ausschliessen'}`}
                      aria-pressed={!!set.excluded}
                      onClick={() => update(ei, (sets) => sets.map((x, i) => (i === si ? { ...x, excluded: !x.excluded } : x)))}
                    >
                      {set.excluded ? 'Aus' : 'Satz'} {si + 1}
                    </button>
                    <NumInput
                      label={`Satz ${si + 1} kg`}
                      decimals
                      value={set.kg == null ? '' : fmtKg(set.kg)}
                      onCommit={(t) => {
                        const kg = t.trim() === '' ? null : parseKg(t);
                        if (kg === set.kg || (t.trim() !== '' && kg == null)) return;
                        update(ei, (sets) => sets.map((x, i) => (i === si ? { ...x, kg } : x)));
                      }}
                    />
                    <span style={{ fontSize: 12, fontWeight: 600, color: C.text3 }}>kg</span>
                    <NumInput
                      label={`Satz ${si + 1} Wiederholungen`}
                      value={String(set.reps)}
                      onCommit={(t) => {
                        const reps = parseInt(t, 10);
                        if (!Number.isFinite(reps) || reps < 0 || reps === set.reps) return;
                        update(ei, (sets) => sets.map((x, i) => (i === si ? { ...x, reps } : x)));
                      }}
                    />
                    <span style={{ fontSize: 12, fontWeight: 600, color: C.text3, flexGrow: 1 }}>Wdh.</span>
                    <button
                      className="cb a"
                      aria-label={`Satz ${si + 1} löschen`}
                      onClick={() => update(ei, (sets) => sets.filter((_, i) => i !== si))}
                      style={{ background: 'rgba(14,26,20,.06)' }}
                    >
                      <Icon name="close" size={16} sw={2.2} />
                    </button>
                  </div>
                ))}
                <button
                  className="btn2 a"
                  onClick={() =>
                    update(ei, (sets) => [
                      ...sets,
                      sets.length ? { kg: sets[sets.length - 1].kg, reps: sets[sets.length - 1].reps } : { kg: ex.bodyweight ? null : 0, reps: e.repMin ?? 8 },
                    ])
                  }
                  style={{ alignSelf: 'flex-start', background: 'rgba(14,26,20,.06)', height: 38, fontSize: 13 }}
                >
                  <Icon name="plus" size={16} /> Satz
                </button>
              </div>
            );
          })}
        </div>

        <button
          className="btn2 a"
          onClick={() => void remove()}
          style={{ marginTop: 18, background: C.downBg, color: C.down, justifyContent: 'center', width: '100%', height: 52 }}
        >
          <Icon name="trash" size={18} /> Einheit löschen
        </button>
      </div>
      {confirmNode}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { EditableNumber, useConfirm, useNow } from '../components/ui';
import { Icon } from '../components/Icon';
import { Img } from '../components/Img';
import { go } from '../state/router';
import { discardWorkout, editSet, finishWorkout, logSet, skipCurrent, useApp } from '../state/store';
import { currentIndex, currentItem, pairedWithNext, pairedWithPrev, restLeftMs } from '../lib/active';
import { lastPerformance, recommendFor, roundKg } from '../lib/progression';
import { exById } from '../lib/planUtil';
import { currentBaseKg } from '../lib/machine';
import { fmtClock, fmtKg, fmtTimer, parseKg, recommendationText, repRange, shortName, splitName } from '../lib/format';
import { unlockAudio } from '../lib/sound';
import type { SetLog } from '../types';
import { C, TONE } from '../theme';

export function Training() {
  const { active, plan, sessions } = useApp();
  const now = useNow(1000);
  const [confirmNode, ask] = useConfirm();
  const [editIdx, setEditIdx] = useState<number | null>(null);

  const it = active ? currentItem(active) : null;
  const ex = it ? exById(plan, it.exerciseId) : null;
  const last = useMemo(() => (ex ? lastPerformance(sessions, ex) : null), [ex, sessions]);
  const setIdx = editIdx ?? it?.logged.length ?? 0;

  const initial = (): SetLog => {
    if (!it) return { kg: null, reps: 0 };
    if (editIdx != null && it.logged[editIdx]) return it.logged[editIdx];
    const t = it.targets[setIdx] ?? it.targets[it.targets.length - 1] ?? { kg: null, reps: it.repMin };
    const prevKg = it.logged.length ? it.logged[it.logged.length - 1].kg : t.kg;
    return { kg: prevKg, reps: t.reps };
  };
  const [draft, setDraft] = useState<SetLog>(initial);
  const draftKey = `${it?.key}-${it?.exerciseId}-${it?.logged.length}-${editIdx}`;
  useEffect(() => {
    setDraft(initial());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  useEffect(() => {
    if (active && !active.current) void finishWorkout().then(() => go('abschluss', true));
  }, [active]);

  if (!active || !it || !ex) {
    return (
      <div className="screen grad">
        <div className="scroll" style={{ display: 'flex', flexDirection: 'column', gap: 16, justifyContent: 'center' }}>
          <p style={{ fontSize: 16, fontWeight: 600, textAlign: 'center' }}>Kein Training aktiv.</p>
          <button className="btn2 g" style={{ justifyContent: 'center' }} onClick={() => go('', true)}>
            Zur Übersicht
          </button>
        </div>
      </div>
    );
  }

  const idx = currentIndex(active);
  const { base, detail } = splitName(ex.name);
  const superset = pairedWithNext(active.items, idx) || pairedWithPrev(active.items, idx);
  const partner = pairedWithNext(active.items, idx) ? active.items[idx + 1] : pairedWithPrev(active.items, idx) ? active.items[idx - 1] : null;
  const planItem = { exerciseId: it.exerciseId, sets: it.sets, repMin: it.repMin, repMax: it.repMax, startKg: it.startKg, restSec: it.restSec, supersetWithNext: false, optional: it.optional };
  const rec = recommendFor(planItem, ex, sessions, { today: active.date, deload: active.deload });
  // Vorgaben stammen vom Start der Einheit (bleiben gleich, auch wenn der Verlauf inzwischen korrigiert wurde)
  const recText = recommendationText({ ...rec, trend: it.trend, kg: it.targets[0]?.kg ?? null, targets: it.targets.map((t) => t.reps) }, planItem, ex);
  const lastSet = last?.sets[setIdx] ?? null;
  const repDiff = lastSet ? draft.reps - lastSet.reps : 0;
  const elapsed = fmtClock((now - active.startedAt) / 1000);
  const restLeft = active.rest ? restLeftMs(active.rest, now) : 0;
  const editing = editIdx != null;
  const kgStr = fmtKg(draft.kg ?? 0);
  const kgSize = kgStr.length > 4 ? 48 : 60;
  const machineBase = currentBaseKg(ex);

  const setKg = (kg: number | null) => setDraft((d) => ({ ...d, kg: kg == null ? null : Math.max(0, roundKg(kg)) }));
  const setReps = (reps: number) => setDraft((d) => ({ ...d, reps: Math.max(0, Math.min(99, Math.round(reps))) }));

  const submit = async () => {
    unlockAudio();
    const set: SetLog = { kg: ex.bodyweight && !draft.kg ? null : draft.kg ?? 0, reps: draft.reps };
    if (editing) {
      await editSet(it.key, editIdx!, set);
      setEditIdx(null);
      return;
    }
    const r = await logSet(set);
    if (r === 'rest') go('pause');
    else if (r === 'finished') go('abschluss', true);
  };

  const skip = async () => {
    if (!it.optional) {
      const ok = await ask({ title: `${shortName(ex)} überspringen?`, text: 'Die Übung fällt heute weg. Beim Beenden kannst du wählen, ob sie im Plan bleibt.', ok: 'Überspringen' });
      if (!ok) return;
    }
    const done = await skipCurrent(it.key);
    if (done) go('abschluss', true);
  };

  const end = async () => {
    const anyLogged = active.items.some((x) => x.logged.length);
    if (!anyLogged) {
      const ok = await ask({ title: 'Einheit verwerfen?', text: 'Noch kein Satz geloggt. Die Einheit wird nicht gespeichert.', ok: 'Verwerfen', cancel: 'Weiter trainieren', danger: true });
      if (ok) {
        await discardWorkout();
        go('', true);
      }
      return;
    }
    const doneCount = new Set(active.items.filter((x) => x.logged.length).map((x) => x.slot)).size;
    const ok = await ask({
      title: 'Einheit speichern?',
      text: `${doneCount} von ${active.slotCount} Übungen erledigt. Die Einheit wird gespeichert und zählt, offene Übungen fallen heute weg.`,
      ok: 'Speichern',
      cancel: 'Weiter trainieren',
    });
    if (!ok) return;
    await finishWorkout();
    go('abschluss', true);
  };

  const chipText = (s: SetLog) => (s.kg ? `${fmtKg(s.kg)} × ${s.reps}` : `${s.reps} Wdh.`);

  return (
    <div className="screen grad">
      {/* Spalte: das Bild wächst in den freien Platz (grosse iPhones), alles andere behält seine Höhe */}
      <div className="scroll" style={{ paddingBottom: 120, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <button className="cb g a" aria-label="Zurück" onClick={() => go('', true)}>
            <Icon name="back" />
          </button>
          {active.rest ? (
            <button className="chip g a" onClick={() => go('pause')} style={{ height: 44, boxSizing: 'border-box', padding: '0 16px', fontSize: 14 }}>
              <Icon name="timer" size={16} />
              Pause · {fmtTimer(restLeft / 1000)}
            </button>
          ) : (
            <span className="chip g" style={{ height: 44, boxSizing: 'border-box', padding: '0 16px', fontSize: 14 }}>
              <Icon name="timer" size={16} />
              {active.workoutName} · {elapsed}
            </span>
          )}
          <button className="cb g a" aria-label="Training beenden" onClick={() => void end()} style={{ width: 'auto', padding: '0 16px', fontSize: 14, fontWeight: 600 }}>
            Beenden
          </button>
        </div>

        <Img file={ex.image} focus={ex.focus} pos="center 22%" as="div" style={{ position: 'relative', flex: '1 0 200px', maxHeight: 400, borderRadius: 32, overflow: 'hidden', marginTop: 16 }}>
          <span className="chip g" style={{ position: 'absolute', top: 12, left: 12, fontSize: 12 }}>
            Übung {idx + 1} von {active.items.length}
          </span>
          <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: 8 }}>
            <button className="cb g a" aria-label="Übung ersetzen" onClick={() => go('ersetzen')}>
              <Icon name="swap" size={18} />
            </button>
            <button className="cb g a" aria-label="Reihenfolge ändern" onClick={() => go('reihenfolge')}>
              <Icon name="list" size={18} />
            </button>
          </div>
          <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '62%', background: 'linear-gradient(180deg, rgba(14,26,20,0) 0%, rgba(14,26,20,.45) 45%, rgba(14,26,20,.78) 100%)' }} />
          <div style={{ position: 'absolute', left: 18, right: 18, bottom: 16, display: 'flex', flexDirection: 'column', color: C.white, textShadow: '0 1px 8px rgba(14,26,20,.35)' }}>
            <span style={{ fontSize: base.length > 22 ? 24 : 28, fontWeight: 700, letterSpacing: -1, lineHeight: 1.1 }}>{base}</span>
            <span style={{ fontSize: 14, fontWeight: 600, color: 'rgba(255,255,255,.85)' }}>
              {detail ? `${detail} · ` : ''}
              {it.sets} × {repRange(it)}
              {superset && partner ? ` · Supersatz mit ${shortName(exById(plan, partner.exerciseId))}` : ''}
              {it.optional ? ' · optional' : ''}
            </span>
          </div>
        </Img>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14, flexShrink: 0 }}>
          <span className="chip" style={{ ...TONE[recText.chip.tone], flexShrink: 0 }}>
            {recText.chip.label}
          </span>
          <span style={{ fontSize: 13, fontWeight: 500, color: C.text2, lineHeight: 1.35 }}>{recText.text}</span>
        </div>

        <div className="g" style={{ flexShrink: 0, marginTop: 14, borderRadius: 28, padding: 18, display: 'flex', flexDirection: 'column', gap: 14, boxShadow: '0 10px 40px rgba(14,26,20,.06)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 15, fontWeight: 700 }}>
              Satz {setIdx + 1} von {Math.max(it.sets, setIdx + 1)}
              {editing ? ' · korrigieren' : ''}
            </span>
            <div style={{ display: 'flex', gap: 5 }} aria-hidden="true">
              {Array.from({ length: it.sets }, (_, i) => (
                <span key={i} style={{ width: 22, height: 6, borderRadius: 99, background: i === setIdx ? C.limeDark : i < it.logged.length ? C.ink : 'rgba(14,26,20,.12)' }} />
              ))}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: C.text2 }}>{ex.bodyweight ? 'Zusatzgewicht · kg' : machineBase > 0 ? 'Scheiben · kg' : 'Gewicht · kg'}</span>
              <EditableNumber
                label="Gewicht in kg"
                value={kgStr}
                className="dot"
                style={{ fontSize: kgSize, height: 60, display: 'flex', alignItems: 'flex-end', color: ex.bodyweight && !draft.kg ? 'rgba(14,26,20,.3)' : C.ink }}
                onCommit={(t) => {
                  const v = parseKg(t);
                  if (v != null) setKg(v);
                }}
              />
              <span style={{ fontSize: 12, fontWeight: 500, color: C.text3 }}>
                {ex.bodyweight && !draft.kg ? 'nur Körpergewicht' : lastSet ? `letztes Mal ${lastSet.kg ? fmtKg(lastSet.kg) : '0'}` : 'Startgewicht'}
              </span>
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <button className="pm" aria-label="Gewicht verringern" onClick={() => setKg((draft.kg ?? 0) - ex.stepKg)} style={{ background: 'rgba(14,26,20,.06)', border: 0, color: C.ink }}>
                  <Icon name="minus" size={18} sw={2.2} />
                </button>
                <button className="pm" aria-label="Gewicht erhöhen" onClick={() => setKg((draft.kg ?? 0) + ex.stepKg)} style={{ background: C.ink, border: 0, color: C.white }}>
                  <Icon name="plus" size={18} sw={2.2} />
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: C.text2 }}>Wiederholungen</span>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, height: 60 }}>
                <EditableNumber
                  label="Wiederholungen"
                  value={String(draft.reps)}
                  decimals={false}
                  className="dot"
                  style={{ fontSize: 60, height: 60, display: 'flex', alignItems: 'flex-end', width: 'auto', minWidth: 40 }}
                  onCommit={(t) => {
                    const v = parseInt(t, 10);
                    if (Number.isFinite(v)) setReps(v);
                  }}
                />
                {repDiff > 0 && (
                  <span className="chip" style={{ background: C.lime, padding: '3px 8px', fontSize: 11 }}>
                    +{repDiff}
                  </span>
                )}
              </div>
              <span style={{ fontSize: 12, fontWeight: 500, color: C.text3 }}>{lastSet ? `letztes Mal ${lastSet.reps}` : `Ziel ${repRange(it)}`}</span>
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <button className="pm" aria-label="Wiederholungen verringern" onClick={() => setReps(draft.reps - 1)} style={{ background: 'rgba(14,26,20,.06)', border: 0, color: C.ink }}>
                  <Icon name="minus" size={18} sw={2.2} />
                </button>
                <button className="pm" aria-label="Wiederholungen erhöhen" onClick={() => setReps(draft.reps + 1)} style={{ background: C.ink, border: 0, color: C.white }}>
                  <Icon name="plus" size={18} sw={2.2} />
                </button>
              </div>
            </div>
          </div>
          {machineBase > 0 && (
            <button
              className="a"
              onClick={() => go(`plan/uebung/${ex.id}`)}
              aria-label={`Grundgewicht der Maschine ${fmtKg(machineBase)} kg, gesamt ${fmtKg(roundKg((draft.kg ?? 0) + machineBase))} kg. Grundgewicht ändern`}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '10px 12px', borderRadius: 16, background: 'rgba(14,26,20,.05)', fontSize: 13, fontWeight: 600, color: C.text2, textAlign: 'left' }}
            >
              <span>
                + {fmtKg(machineBase)} kg Grundgewicht = <span style={{ color: C.ink, fontWeight: 700 }}>{fmtKg(roundKg((draft.kg ?? 0) + machineBase))} kg gesamt</span>
              </span>
              <Icon name="chevron" size={16} />
            </button>
          )}
        </div>

        {/* Polster oben/unten für die vergrösserte Tippfläche (.hit), Position bleibt gleich */}
        <div className="hscroll" style={{ display: 'flex', gap: 6, padding: '8px 2px', margin: '6px -2px -6px', flexShrink: 0 }}>
          {Array.from({ length: it.sets }, (_, i) => {
            const done = i < it.logged.length;
            const cur = i === setIdx;
            if (done) {
              return (
                <button
                  key={i}
                  className="chip a hit"
                  onClick={() => setEditIdx(editIdx === i ? null : i)}
                  aria-label={`Satz ${i + 1} korrigieren`}
                  style={{ background: C.ink, color: C.white, flexShrink: 0, ...(cur ? { outline: `2px solid ${C.limeDark}` } : {}) }}
                >
                  ✓ {i + 1} · {chipText(it.logged[i])}
                </button>
              );
            }
            if (cur) {
              return (
                <span key={i} className="chip" style={{ background: 'rgba(14,26,20,.06)', color: C.ink, outline: `2px solid ${C.limeDark}`, flexShrink: 0 }}>
                  {i + 1} · läuft
                </span>
              );
            }
            const t = it.targets[i] ?? it.targets[it.targets.length - 1];
            return (
              <span key={i} className="chip" style={{ background: 'rgba(14,26,20,.06)', color: C.ink2, flexShrink: 0 }}>
                {i + 1} · {t ? chipText({ kg: it.logged.length ? draft.kg : t.kg, reps: t.reps }) : '–'}
              </span>
            );
          })}
        </div>
      </div>

      <div className="bottom" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button className="primary" onClick={() => void submit()} style={{ flexGrow: 1, width: 'auto' }}>
          <span className="ic">
            <Icon name="check" size={16} sw={3} color={C.ink} />
          </span>
          {editing ? `Satz ${setIdx + 1} speichern` : `Satz ${setIdx + 1} erledigt`}
        </button>
        {editing ? (
          <button className="cb g a" aria-label="Korrektur abbrechen" onClick={() => setEditIdx(null)} style={{ width: 64, height: 64 }}>
            <Icon name="close" size={20} />
          </button>
        ) : (
          <button className="cb g a" aria-label="Übung überspringen" onClick={() => void skip()} style={{ width: 64, height: 64 }}>
            <Icon name="skip" size={20} />
          </button>
        )}
      </div>
      {confirmNode}
    </div>
  );
}

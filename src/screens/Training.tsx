import { useEffect, useMemo, useState } from 'react';
import { SetFeedback } from '../components/SetFeedback';
import { useGym } from '../state/useGym';
import { EditableNumber, Sheet, SheetHead, useConfirm, useNow } from '../components/ui';
import { Icon } from '../components/Icon';
import { Superset } from '../components/Superset';
import { Img } from '../components/Img';
import { go } from '../state/router';
import { discardWorkout, editSet, finishWorkout, laterCurrent, logSet, skipCurrent } from '../state/store';
import { canDefer, currentIndex, currentItem, currentPair, restLeftMs, shortLeft, remainingTime } from '../lib/active';
import { liveGoal, lastPerformance, recommendFor, roundKg } from '../lib/progression';
import { exById } from '../lib/planUtil';
import { currentBaseKg } from '../lib/machine';
import { fmtClock, fmtTime, fmtKg, fmtTimer, parseKg, recommendationText, repRange, shortName, splitName } from '../lib/format';
import { unlockAudio } from '../lib/sound';
import type { Exercise, SetLog } from '../types';
import { C } from '../theme';

export function Training() {
  const { active, plan, history: sessions, settings, gym } = useGym();
  const [zoom, setZoom] = useState<Exercise | null>(null);
  const now = useNow(1000);
  const [confirmNode, ask] = useConfirm();
  const [skipping, setSkipping] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editIdx, setEditIdx] = useState<number | null>(null);

  const it = active ? currentItem(active) : null;
  const ex = it ? exById(plan, it.exerciseId) : null;
  const last = useMemo(() => (ex ? lastPerformance(sessions, ex) : null), [ex, sessions]);
  const setIdx = editIdx ?? it?.logged.length ?? 0;

  const initial = (): SetLog => {
    if (!it) return { kg: null, reps: 0 };
    if (editIdx != null && it.logged[editIdx]) return it.logged[editIdx];
    if (active?.restoredDraft) return active.restoredDraft;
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
  const pair = currentPair(active);
  const planItem = {
    exerciseId: it.exerciseId,
    sets: it.sets,
    repMin: it.repMin,
    repMax: it.repMax,
    startKg: it.startKg,
    restSec: it.restSec,
    supersetWithNext: false,
    optional: it.optional,
  };
  const rec = recommendFor(planItem, ex, sessions, { today: active.date, deload: active.deload });
  // Vorgaben stammen vom Start der Einheit (bleiben gleich, auch wenn der Verlauf inzwischen korrigiert wurde)
  const recText = recommendationText({ ...rec, trend: it.trend, kg: it.targets[0]?.kg ?? null, targets: it.targets.map((t) => t.reps) }, planItem, ex);
  const lastSet = last?.sets[setIdx] ?? null;
  const repDiff = lastSet && (draft.kg ?? 0) === (lastSet.kg ?? 0) ? draft.reps - lastSet.reps : 0;
  const elapsed = fmtClock((now - active.startedAt) / 1000);
  const restLeft = active.rest ? restLeftMs(active.rest, now) : 0;
  const editing = editIdx != null;
  const goal = active.deload || editing || rec.reason === 'comeback' ? null : liveGoal(it.logged, draft.kg, it, ex.stepKg);
  const deadline = shortLeft(active, now);
  const eta = remainingTime(active, now, settings.defaultRestSec);
  const finishTime = fmtTime(now + Math.min(eta * 1000, deadline));
  const ratio = gym?.machines[ex.id]?.ratio ?? 1;
  const kgStr = fmtKg(draft.kg ?? 0);
  const kgSize = kgStr.length > 4 ? 48 : 60;
  const machineBase = currentBaseKg(ex);
  const perDumbbell = 'perDumbbell' in ex && ex.perDumbbell === true;

  const setKg = (kg: number | null) => setDraft((d) => ({ ...d, kg: kg == null ? null : Math.max(0, roundKg(kg)) }));
  const setReps = (reps: number) => setDraft((d) => ({ ...d, reps: Math.max(0, Math.min(99, Math.round(reps))) }));

  const submit = async () => {
    unlockAudio();
    const set: SetLog = { kg: ex.bodyweight && !draft.kg ? null : (draft.kg ?? 0), reps: draft.reps };
    if (editing) {
      await editSet(it.key, editIdx!, set);
      setEditIdx(null);
      return;
    }
    // Beim direkten Wechsel im Supersatz erst nach dem lokalen Speichern erneut freigeben.
    setSaving(true);
    try {
      const r = await logSet(set);
      if (r === 'rest') go('pause');
      else if (r === 'finished') go('abschluss', true);
    } finally {
      setSaving(false);
    }
  };

  const deferrable = canDefer(active);
  const later = async () => {
    setSkipping(false);
    await laterCurrent(it.key);
  };
  const skip = async () => {
    setSkipping(false);
    const done = await skipCurrent(it.key);
    if (done) go('abschluss', true);
  };

  const end = async () => {
    const anyLogged = active.items.some((x) => x.logged.length);
    if (!anyLogged) {
      const ok = await ask({
        title: 'Einheit verwerfen?',
        text: 'Noch kein Satz geloggt. Die Einheit wird nicht gespeichert.',
        ok: 'Verwerfen',
        cancel: 'Weiter trainieren',
        danger: true,
      });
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
    <div className="screen focus-mode">
      <div className="scroll">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <button className="cb g a" aria-label="Zurück" onClick={() => go('', true)}>
            <Icon name="back" />
          </button>
          <SetFeedback undo={editing ? undefined : active.undo}>
            {active.rest ? (
              <button className="chip g a" onClick={() => go('pause')} style={{ height: 44, boxSizing: 'border-box', padding: '0 16px', fontSize: 14 }}>
                <Icon name="timer" size={16} />
                Pause · {fmtTimer(restLeft / 1000)}
              </button>
            ) : (
              <span className="chip g" style={{ height: 44, boxSizing: 'border-box', padding: '0 16px', fontSize: 14 }}>
                <Icon name="timer" size={16} />
                {active.short ? `Kurz · ${elapsed} / 45:00` : `${active.workoutName} · ${elapsed}`}
              </span>
            )}
          </SetFeedback>
          <button
            className="cb g a"
            aria-label="Training beenden"
            onClick={() => void end()}
            style={{ width: 'auto', padding: '0 16px', fontSize: 14, fontWeight: 600 }}
          >
            Beenden
          </button>
        </div>

        <div className="pace">
          <div className="segments" aria-label={`Übung ${idx + 1} von ${active.items.length}`}>
            {active.items.map((x) => (
              <span key={x.key} style={{ background: x.status === 'skipped' ? '#987660' : undefined }}>
                <i style={{ width: `${(100 * x.logged.length) / x.sets}%` }} />
              </span>
            ))}
          </div>
          <div className="between">
            <span>
              Übung {idx + 1} von {active.items.length}
            </span>
            <span>
              {active.short && eta * 1000 > deadline ? 'Zeitlimit' : 'Ende ca.'} {finishTime}
            </span>
          </div>
        </div>
        <div className={pair ? 'duo-head' : 'exercise-head'}>
          {pair ? (
            <>
              <h1 className="sr">{base}</h1>
              <Superset active={active} plan={plan} onZoom={setZoom} />
            </>
          ) : (
            <>
              <button className="a" aria-label="Übungsbild vergrössern" onClick={() => setZoom(ex)}>
                <Img file={ex.image} focus={ex.focus} pos="center 22%" style={{ borderRadius: 21 }} />
              </button>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h1>{base}</h1>
                <span>
                  {detail && detail + ' · '}
                  {it.sets} × {repRange(it)}
                  {it.optional && ' · optional'}
                </span>
              </div>
            </>
          )}
          <div style={{ display: 'grid', gap: 6 }}>
            <button className="cb a" aria-label="Übung ersetzen" onClick={() => go('ersetzen')}>
              <Icon name="swap" size={18} />
            </button>
            <button className="cb a" aria-label="Reihenfolge ändern" onClick={() => go('reihenfolge')}>
              <Icon name="list" size={18} />
            </button>
          </div>
        </div>
        {last && (
          <div className="ghost">
            <div>
              <small>
                Zuletzt · {last.date.slice(8)}.{last.date.slice(5, 7)}.
              </small>
              <b>{last.sets.map(chipText).join('   /   ')}</b>
            </div>
            <div>
              <small>Ziel heute</small>
              <b>{it.targets.map(chipText).join('   /   ')}</b>
            </div>
          </div>
        )}
        <div className="set-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 15, fontWeight: 700 }}>
              Satz {setIdx + 1} von {Math.max(it.sets, setIdx + 1)}
              {editing ? ' · korrigieren' : ''}
            </span>
            <div style={{ display: 'flex', gap: 5 }} aria-hidden="true">
              {Array.from({ length: it.sets }, (_, i) => (
                <span
                  key={i}
                  style={{ width: 22, height: 6, borderRadius: 99, background: i === setIdx ? C.limeDark : i < it.logged.length ? C.white : '#3A5042' }}
                />
              ))}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: C.text2 }}>
                {ex.bodyweight ? 'Zusatzgewicht · kg' : machineBase > 0 ? 'Scheiben · kg' : perDumbbell ? 'Pro Hantel · kg' : 'Gewicht · kg'}
              </span>
              <EditableNumber
                label="Gewicht in kg"
                value={kgStr}
                className="dot weight-value"
                style={{
                  fontSize: kgSize,
                  height: 60,
                  display: 'flex',
                  alignItems: 'flex-end',
                  color: ex.bodyweight && !draft.kg ? 'rgba(14,26,20,.3)' : C.ink,
                }}
                onCommit={(t) => {
                  const v = parseKg(t);
                  if (v != null) setKg(v);
                }}
              />
              <span style={{ fontSize: 12, fontWeight: 500, color: C.text3 }}>
                {ex.bodyweight && !draft.kg ? 'nur Körpergewicht' : lastSet ? `letztes Mal ${lastSet.kg ? fmtKg(lastSet.kg) : '0'}` : 'Startgewicht'}
              </span>
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <button
                  className="pm"
                  aria-label="Gewicht verringern"
                  onClick={() => setKg((draft.kg ?? 0) - ex.stepKg)}
                  style={{ background: 'rgba(14,26,20,.06)', border: 0, color: C.ink }}
                >
                  <Icon name="minus" size={18} sw={2.2} />
                </button>
                <button
                  className="pm"
                  aria-label="Gewicht erhöhen"
                  onClick={() => setKg((draft.kg ?? 0) + ex.stepKg)}
                  style={{ background: C.ink, border: 0, color: C.white }}
                >
                  <Icon name="plus" size={18} sw={2.2} />
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: C.text2 }}>Wiederholungen</span>
              <div className="reps-field" style={{ display: 'flex', alignItems: 'flex-start', gap: 6, height: 60 }}>
                <EditableNumber
                  label="Wiederholungen"
                  value={String(draft.reps)}
                  decimals={false}
                  className="dot reps-value"
                  style={{ fontSize: 60, height: 60, display: 'flex', alignItems: 'flex-end', width: 'auto', minWidth: 40 }}
                  onCommit={(t) => {
                    const v = parseInt(t, 10);
                    if (Number.isFinite(v)) setReps(v);
                  }}
                />
                {repDiff > 0 && (
                  <span className="chip" style={{ background: C.lime, color: C.ink, padding: '3px 8px', fontSize: 11 }}>
                    +{repDiff}
                  </span>
                )}
              </div>
              <span style={{ fontSize: 12, fontWeight: 500, color: C.text3 }}>{lastSet ? `letztes Mal ${lastSet.reps}` : `Ziel ${repRange(it)}`}</span>
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <button
                  className="pm"
                  aria-label="Wiederholungen verringern"
                  onClick={() => setReps(draft.reps - 1)}
                  style={{ background: 'rgba(14,26,20,.06)', border: 0, color: C.ink }}
                >
                  <Icon name="minus" size={18} sw={2.2} />
                </button>
                <button
                  className="pm"
                  aria-label="Wiederholungen erhöhen"
                  onClick={() => setReps(draft.reps + 1)}
                  style={{ background: C.ink, border: 0, color: C.white }}
                >
                  <Icon name="plus" size={18} sw={2.2} />
                </button>
              </div>
            </div>
          </div>
          {machineBase > 0 && (
            <button
              className="a"
              disabled={!!gym}
              onClick={() => go(`plan/uebung/${ex.id}`)}
              aria-label={`Grundgewicht der Maschine ${fmtKg(machineBase)} kg, gesamt ${fmtKg(roundKg((draft.kg ?? 0) + machineBase))} kg. Grundgewicht ändern`}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '10px 12px',
                borderRadius: 16,
                background: 'rgba(14,26,20,.05)',
                fontSize: 13,
                fontWeight: 600,
                color: C.text2,
                textAlign: 'left',
              }}
            >
              <span>
                + {fmtKg(machineBase)} kg Grundgewicht ={' '}
                <span style={{ color: C.ink, fontWeight: 700 }}>{fmtKg(roundKg((draft.kg ?? 0) + machineBase))} kg gesamt</span>
              </span>
              {!gym && <Icon name="chevron" size={16} />}
            </button>
          )}
        </div>

        {ratio !== 1 && (
          <small className="ratio">
            Kabel {ratio}:1 · {fmtKg(roundKg(((draft.kg ?? 0) + machineBase) / ratio))} kg rechnerisch am Griff
          </small>
        )}
        {/* Polster oben/unten für die vergrösserte Tippfläche (.hit), Position bleibt gleich */}
        <div className="hscroll">
          {Array.from({ length: it.sets }, (_, i) => {
            const done = i < it.logged.length;
            const cur = i === setIdx;
            if (done) {
              return (
                <button
                  key={i}
                  className="chip a hit completed"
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
                <span
                  key={i}
                  className="chip current-set"
                  style={{ background: 'rgba(14,26,20,.06)', color: C.ink, outline: `2px solid ${C.limeDark}`, flexShrink: 0 }}
                >
                  {i + 1} · läuft
                </span>
              );
            }
            const t = it.targets[i] ?? it.targets[it.targets.length - 1];
            return (
              <span key={i} className="chip future-set" style={{ background: 'rgba(14,26,20,.06)', color: C.ink2, flexShrink: 0 }}>
                {i + 1} · {t ? chipText({ kg: it.logged.length ? draft.kg : t.kg, reps: t.reps }) : '–'}
              </span>
            );
          })}
        </div>
        <div className="coach" aria-live="polite">
          {active.moment && !active.rest && now - active.moment.at < 5000 && (
            <span className="quick-moment" role="status">
              <Img file={active.moment.file} pos="center 25%" />
              {active.moment.pair ? 'Supersatz' : 'Übung'} geschafft
            </span>
          )}
          {goal ? (
            <>
              <b>
                ↑ {goal.reps} Wdh. für {fmtKg(goal.next)} kg{ex.bodyweight && ' Zusatz'}
              </b>
              <span>
                Ab {goal.reps} Wdh. schlägt LiftLog {fmtKg(ex.stepKg)} kg mehr vor.
              </span>
            </>
          ) : (
            <>
              <b>{editing ? 'Satz korrigieren' : recText.chip.label}</b>
              <span>{editing ? 'Nach dem Speichern geht es beim offenen Satz weiter.' : recText.text}</span>
            </>
          )}
        </div>
      </div>
      {zoom && (
        <Sheet label="Übungsbild" onClose={() => setZoom(null)}>
          <SheetHead title={zoom.name} onClose={() => setZoom(null)} />
          <Img file={zoom.image} pos="center" style={{ height: '65dvh', borderRadius: 22, backgroundSize: 'contain', backgroundColor: C.ink }} />
        </Sheet>
      )}

      <div className="bottom" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button className="primary" disabled={saving || draft.reps < 1} onClick={() => void submit()} style={{ flexGrow: 1, width: 'auto' }}>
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
          <button className="cb g a" aria-label="Übung überspringen" onClick={() => (it.optional ? void skip() : setSkipping(true))} style={{ width: 64, height: 64 }}>
            <Icon name="skip" size={20} />
          </button>
        )}
      </div>
      {skipping && (
        <Sheet label="Übung überspringen" onClose={() => setSkipping(false)}>
          <SheetHead title={`${shortName(ex)} überspringen?`} onClose={() => setSkipping(false)} />
          <p style={{ margin: 0, fontSize: 14, fontWeight: 500, color: C.text2, lineHeight: 1.45 }}>
            {deferrable
              ? `Gerät besetzt? Mit «Später machen» kommt ${pair ? 'der ganze Supersatz' : 'die Übung'} heute nochmals dran.`
              : 'Das ist die letzte offene Übung. Ohne sie ist das Training fertig.'}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {deferrable && (
              <button className="primary" onClick={() => void later()}>
                Später machen
              </button>
            )}
            <button className={deferrable ? 'btn2 g' : 'primary'} onClick={() => void skip()} style={deferrable ? { justifyContent: 'center', height: 52 } : undefined}>
              Heute auslassen
            </button>
          </div>
        </Sheet>
      )}
      {confirmNode}
    </div>
  );
}

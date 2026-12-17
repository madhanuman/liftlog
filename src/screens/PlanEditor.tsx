import { useEffect, useState, type ReactNode } from 'react';
import { BackButton, EditableNumber, Redirect, Sheet, SheetHead, Switch, useConfirm } from '../components/ui';
import { Icon } from '../components/Icon';
import { Img } from '../components/Img';
import { ImageEditor } from '../components/ImageEditor';
import { go } from '../state/router';
import { isLeg, workoutBlocks } from '../lib/program';
import { gymSessions } from '../lib/gym';
import { getState, savePlan, saveWorkout, useApp } from '../state/store';
import { exById, uniqueId } from '../lib/planUtil';
import { baseName, fmtKg, shortName, listName, fmtRest, parseKg, repRange } from '../lib/format';
import { currentBaseKg } from '../lib/machine';
import { jumpHint, roundKg } from '../lib/progression';
import type { Exercise, Plan, PlanItem, Session, Workout } from '../types';
import { C, TONE } from '../theme';

/* ---------- Bausteine ---------- */

function Header({ title, onBack, kicker }: { title: string; onBack: () => void; kicker?: string }) {
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <BackButton onClick={onBack} />
        {kicker && (
          <span className="chip g" style={{ height: 44, boxSizing: 'border-box', padding: '0 16px', fontSize: 14 }}>
            {kicker}
          </span>
        )}
      </div>
      <h1 style={{ margin: '22px 0 16px', fontSize: 30, lineHeight: 1.12, fontWeight: 700, letterSpacing: -1 }}>{title}</h1>
    </>
  );
}

function Card({ children, pad = '4px 14px' }: { children: ReactNode; pad?: string }) {
  return (
    <div className="g" style={{ borderRadius: 24, padding: pad }}>
      {children}
    </div>
  );
}

const sep = { borderTop: '1px solid rgba(14,26,20,.07)' };

function Step({ label, value, onDec, onInc, first, hint, onEdit }: { label: string; value: string; onDec: () => void; onInc: () => void; first?: boolean; hint?: string; onEdit?: (text: string) => void }) {
  return (
    <div className="set" style={first ? undefined : sep}>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>{label}</span>
        {hint && <span style={{ fontSize: 12, fontWeight: 500, color: C.text3 }}>{hint}</span>}
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button className="cb" onClick={onDec} aria-label={`${label} weniger`} style={{ border: 0, background: 'rgba(14,26,20,.06)' }}>
          <Icon name="minus" size={16} sw={2.4} />
        </button>
        {onEdit ? (
          <span style={{ width: 58, display: 'flex', justifyContent: 'center' }}>
            <EditableNumber label={label} value={value} className="dot" onCommit={onEdit} style={{ fontSize: 22, textAlign: 'center' }} />
          </span>
        ) : (
          <span className="dot" style={{ fontSize: 22, minWidth: 58, textAlign: 'center' }}>
            {value}
          </span>
        )}
        <button className="cb" onClick={onInc} aria-label={`${label} mehr`} style={{ border: 0, background: 'rgba(14,26,20,.06)' }}>
          <Icon name="plus" size={16} sw={2.4} />
        </button>
      </div>
    </div>
  );
}

function Toggle({ label, hint, on, onChange, first }: { label: string; hint?: string; on: boolean; onChange: (v: boolean) => void; first?: boolean }) {
  return (
    <div className="set" style={first ? undefined : sep}>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>{label}</span>
        {hint && <span style={{ fontSize: 12, fontWeight: 500, color: C.text3 }}>{hint}</span>}
      </span>
      <Switch on={on} label={label} onChange={onChange} />
    </div>
  );
}

function TextField({ label, value, onCommit, placeholder, list }: { label: string; value: string; onCommit: (v: string) => void; placeholder?: string; list?: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <label className="field" style={{ background: 'rgba(255,255,255,.62)', border: '1px solid rgba(255,255,255,.9)' }}>
      <span style={{ fontSize: 12, fontWeight: 700, color: C.text2, width: 74, flexShrink: 0 }}>{label}</span>
      <input value={v} placeholder={placeholder} list={list} onChange={(e) => setV(e.target.value)} onBlur={() => v.trim() !== value && onCommit(v.trim())} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
    </label>
  );
}

function ExerciseRow({ ex, all, meta, onClick, right }: { ex: Exercise; all: Exercise[]; meta: string; onClick: () => void; right?: ReactNode }) {
  return (
    <button className="row a g" onClick={onClick} style={{ borderRadius: 22, padding: '8px 14px 8px 8px' }}>
      <Img file={ex.image} focus={ex.focus} style={{ width: 48, height: 48, borderRadius: 999, flexShrink: 0 }} />
      <span style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1, minWidth: 0 }}>
        <span style={{ fontSize: 15, fontWeight: 700 }}>{listName(ex, all)}</span>
        <span style={{ fontSize: 13, fontWeight: 500, color: C.text2 }}>{meta}</span>
      </span>
      {right ?? <Icon name="chevron" color={C.text4} />}
    </button>
  );
}

/* ---------- Übersicht ---------- */

export function PlanList() {
  const { plan, settings } = useApp();
  const muscles = [...new Set(plan.exercises.map((e) => e.muscle || 'Ohne Muskel'))].sort((a, b) => a.localeCompare(b, 'de'));

  const addWorkout = async () => {
    const p = getState().plan;
    const id = uniqueId('Neue Einheit', p.workouts.map((w) => w.id));
    const w: Workout = { id, name: 'Neue Einheit', kind: 'custom', image: null, optionalInCycle: false, items: [] };
    await savePlan({ ...p, workouts: [...p.workouts, w] });
    go(`plan/einheit/${id}`);
  };

  const addExercise = async () => {
    const p = getState().plan;
    const id = uniqueId('Neue Übung', p.exercises.map((e) => e.id));
    const e: Exercise = { id, name: 'Neue Übung', muscle: '', image: null, stepKg: settings.defaultStepKg, bodyweight: false, custom: true };
    await savePlan({ ...p, exercises: [...p.exercises, e] });
    go(`plan/uebung/${id}`);
  };

  return (
    <div className="screen grad55">
      <div className="scroll" style={{ paddingBottom: 60 }}>
        <Header title="Plan" onBack={() => go('einstellungen', true)} />

        <p className="lbl">Einheiten</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {plan.workouts.map((w) => {
            const ci = plan.cycle.indexOf(w.id);
            return (
              <button key={w.id} className="row a g" onClick={() => go(`plan/einheit/${w.id}`)} style={{ borderRadius: 22, padding: '8px 14px 8px 8px' }}>
                <Img file={w.image} focus={w.focus} style={{ width: 52, height: 52, borderRadius: 999, flexShrink: 0 }} />
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 15, fontWeight: 700 }}>{w.name}</span>
                  <span style={{ fontSize: 13, fontWeight: 500, color: C.text2 }}>
                    {w.items.length} Übungen · {ci >= 0 ? `Zyklus ${ci + 1}${w.optionalInCycle ? ' · optional' : ''}` : 'nicht im Zyklus'}
                  </span>
                </span>
                <Icon name="chevron" color={C.text4} />
              </button>
            );
          })}
          <button className="btn2 a" onClick={() => void addWorkout()} style={{ background: 'rgba(14,26,20,.06)', justifyContent: 'center', height: 52, borderRadius: 20 }}>
            <Icon name="plus" size={18} /> Einheit
          </button>
        </div>

        <p className="lbl" style={{ marginTop: 22 }}>
          Übungen im Katalog
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {muscles.map((m) => (
            <div key={m} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: C.text3, marginLeft: 4 }}>{m}</span>
              {plan.exercises
                .filter((e) => (e.muscle || 'Ohne Muskel') === m)
                .map((e) => (
                  <ExerciseRow key={e.id} ex={e} all={plan.exercises} meta={`Schritt ${fmtKg(e.stepKg)} kg${e.bodyweight ? ' · Körpergewicht' : ''}`} onClick={() => go(`plan/uebung/${e.id}`)} />
                ))}
            </div>
          ))}
          <button className="btn2 a" onClick={() => void addExercise()} style={{ background: 'rgba(14,26,20,.06)', justifyContent: 'center', height: 52, borderRadius: 20 }}>
            <Icon name="plus" size={18} /> Übung
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Einheit bearbeiten ---------- */

// Beim Entfernen oder Verschieben nie unbemerkt einen neuen Partner zuordnen.
function keepPairs(before: PlanItem[], after: PlanItem[]) {
  return after.map((it, i) => (it.supersetWithNext && before[before.indexOf(it) + 1] !== after[i + 1] ? { ...it, supersetWithNext: false } : it));
}

function ItemCard({
  it,
  i,
  w,
  plan,
  sessions,
  onChange,
  onMove,
  onRemove,
}: {
  it: PlanItem;
  i: number;
  w: Workout;
  plan: Plan;
  sessions: Session[];
  onChange: (p: Partial<PlanItem>) => void;
  onMove: (d: number) => void;
  onRemove: () => void;
}) {
  const ex = exById(plan, it.exerciseId);
  const jump = jumpHint(it, ex, sessions);
  const inGroup = (j: number) => !!w.items[j] && isLeg(ex.muscle) === isLeg(exById(plan, w.items[j].exerciseId).muscle);
  const second = w.items[i - 1]?.supersetWithNext;
  const restless = it.supersetWithNext && i < w.items.length - 1;
  const step = ex.stepKg || 2.5;
  return (
    <div className="g" style={{ borderRadius: 24, padding: '12px 14px 4px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingBottom: 8 }}>
        <span className="dot" style={{ fontSize: 20, width: 20, textAlign: 'center', color: C.text4 }}>
          {i + 1}
        </span>
        <Img file={ex.image} focus={ex.focus} style={{ width: 44, height: 44, borderRadius: 999, flexShrink: 0 }} />
        <button className="a" onClick={() => go(`plan/uebung/${ex.id}`)} style={{ display: 'flex', flexDirection: 'column', gap: 1, flexGrow: 1, minWidth: 0, textAlign: 'left' }}>
          <span style={{ fontSize: 15, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{listName(ex, plan.exercises)}</span>
          <span style={{ fontSize: 12, fontWeight: 500, color: C.text3 }}>
            {it.sets} × {repRange(it)}
            {ex.muscle ? ` · ${ex.muscle}` : ''}
          </span>
        </button>
        <button
          className="cb"
          disabled={!inGroup(i - (second ? 2 : 1))}
          onClick={() => onMove(-1)}
          aria-label="Nach vorne"
          style={{ width: 36, height: 36, border: 0, background: 'rgba(14,26,20,.06)' }}
        >
          <Icon name="up" size={16} sw={2.2} />
        </button>
        <button
          className="cb"
          disabled={!inGroup(i + (restless ? 2 : 1))}
          onClick={() => onMove(1)}
          aria-label="Nach hinten"
          style={{ width: 36, height: 36, border: 0, background: 'rgba(14,26,20,.06)' }}
        >
          <Icon name="down" size={16} sw={2.2} />
        </button>
        <button className="cb" onClick={onRemove} aria-label="Aus der Einheit entfernen" style={{ width: 36, height: 36, border: 0, background: C.downBg, color: C.down }}>
          <Icon name="close" size={16} sw={2.2} />
        </button>
      </div>
      <Step first label="Sätze" value={String(it.sets)} onDec={() => onChange({ sets: Math.max(1, it.sets - 1) })} onInc={() => onChange({ sets: Math.min(10, it.sets + 1) })} />
      <Step label="Wdh. min" value={String(it.repMin)} onDec={() => onChange({ repMin: Math.max(1, it.repMin - 1) })} onInc={() => onChange({ repMin: it.repMin + 1, repMax: Math.max(it.repMax, it.repMin + 1) })} />
      <Step label="Wdh. max" value={String(it.repMax)} onDec={() => onChange({ repMax: Math.max(1, it.repMax - 1), repMin: Math.min(it.repMin, Math.max(1, it.repMax - 1)) })} onInc={() => onChange({ repMax: it.repMax + 1 })} />
      {jump && (
        <div className="set" style={{ ...sep, padding: '10px 4px' }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: C.down, lineHeight: 1.35 }}>
            Schritt {fmtKg(ex.stepKg)} kg = {jump.pct} % mehr Gewicht. Ein breiterer Bereich fängt den Sprung auf.
          </span>
          <button className="chip a hit" aria-label={`Bereich ${jump.repMin}–${jump.repMax} Wdh. übernehmen`} onClick={() => onChange({ repMax: jump.repMax })} style={{ ...TONE.down, flexShrink: 0 }}>
            {jump.repMin}–{jump.repMax} Wdh.
          </button>
        </div>
      )}
      {restless ? (
        <div className="set" style={sep}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>Pause</span>
          <span style={{ fontSize: 13, fontWeight: 600, color: C.text3 }}>keine, Supersatz</span>
        </div>
      ) : (
        <Step
          label="Pause"
          value={it.restSec == null ? 'Std.' : fmtRest(it.restSec)}
          hint={it.restSec == null ? 'Standardpause' : undefined}
          onDec={() => onChange({ restSec: Math.max(15, (it.restSec ?? getState().settings.defaultRestSec) - 15) })}
          onInc={() => onChange({ restSec: Math.min(600, (it.restSec ?? getState().settings.defaultRestSec) + 15) })}
        />
      )}
      <Step
        label={ex.bodyweight ? 'Zusatz kg' : 'Start kg'}
        hint={currentBaseKg(ex) > 0 ? 'Scheiben, ohne Verlauf' : 'ohne Verlauf'}
        value={it.startKg == null ? '–' : fmtKg(it.startKg)}
        onDec={() => onChange({ startKg: it.startKg == null ? null : roundKg(Math.max(0, it.startKg - step)) || (ex.bodyweight ? null : 0) })}
        onInc={() => onChange({ startKg: roundKg((it.startKg ?? 0) + step) })}
      />
      {second ? (
        <div className="info-note">Supersatz mit {shortName(exById(plan, w.items[i - 1].exerciseId))} · 2. Übung</div>
      ) : (
        inGroup(i + 1) && (
          <Toggle
            label="Supersatz"
            hint={`Mit ${shortName(exById(plan, w.items[i + 1].exerciseId))} · Pause nach beiden`}
            on={it.supersetWithNext}
            onChange={(v) => onChange({ supersetWithNext: v })}
          />
        )
      )}
      <Toggle label="Optional" hint="darf ohne Nachfrage wegfallen" on={it.optional} onChange={(v) => onChange({ optional: v })} />
    </div>
  );
}

export function ExercisePicker({ onPick, onClose, exclude }: { onPick: (id: string) => void; onClose: () => void; exclude: string[] }) {
  const { plan, settings } = useApp();
  const [q, setQ] = useState('');
  const n = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const list = plan.exercises.filter((e) => !exclude.includes(e.id) && n(`${e.name} ${e.short ?? ''} ${e.muscle}`).includes(n(q.trim())));
  const create = async () => {
    const p = getState().plan;
    const id = uniqueId(q.trim(), p.exercises.map((e) => e.id));
    await savePlan({ ...p, exercises: [...p.exercises, { id, name: q.trim(), muscle: '', image: null, stepKg: settings.defaultStepKg, bodyweight: false, custom: true }] });
    onPick(id);
  };
  return (
    <Sheet label="Übung hinzufügen" onClose={onClose}>
      <SheetHead kicker="Katalog" title="Übung hinzufügen" onClose={onClose} />
      <label className="field">
        <Icon name="search" size={18} />
        <span className="sr">Suchen</span>
        <input type="search" placeholder="Suchen oder neu anlegen" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto', minHeight: 0 }}>
        {q.trim() && !plan.exercises.some((e) => n(e.name) === n(q.trim())) && (
          <button className="row" onClick={() => void create()} style={{ background: 'rgba(255,255,255,.55)', border: '2px dashed rgba(14,26,20,.2)', flexShrink: 0 }}>
            <span style={{ width: 48, height: 48, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(14,26,20,.06)', flexShrink: 0 }}>
              <Icon name="plus" size={20} />
            </span>
            <span style={{ fontSize: 15, fontWeight: 700 }}>«{q.trim()}» anlegen</span>
          </button>
        )}
        {list.map((e) => (
          <ExerciseRow key={e.id} ex={e} all={plan.exercises} meta={e.muscle || 'ohne Muskel'} onClick={() => onPick(e.id)} right={<Icon name="plus" color={C.ink} />} />
        ))}
      </div>
    </Sheet>
  );
}

export function WorkoutEdit({ id }: { id: string }) {
  const { plan, sessions:allSessions } = useApp();
  const sessions = gymSessions(allSessions);
  const [picker, setPicker] = useState(false);
  const [confirmNode, ask] = useConfirm();
  const w = plan.workouts.find((x) => x.id === id);
  if (!w) return <Redirect to="plan" />;

  const save = (patch: Partial<Workout>) => void saveWorkout({ ...w, ...patch });
  const setItem = (i: number, p: Partial<PlanItem>) =>
    save({ items: w.items.map((x, j) => (j === i ? { ...x, ...p } : p.supersetWithNext && Math.abs(j - i) === 1 ? { ...x, supersetWithNext: false } : x)) });
  const moveItem = (i: number, d: number) => {
    const blocks = workoutBlocks(w.items);
    const from = blocks.findIndex((block) => block.includes(w.items[i]));
    const to = from + d;
    if (from < 0 || !blocks[to]) return;
    [blocks[from], blocks[to]] = [blocks[to], blocks[from]];
    save({ items: blocks.flat() });
  };
  const ci = plan.cycle.indexOf(w.id);
  const setCycle = (cycle: string[], patch: Partial<Workout> = {}) => {
    const p = getState().plan;
    void savePlan({ ...p, cycle, workouts: p.workouts.map((x) => (x.id === w.id ? { ...x, ...patch } : x)) });
  };
  const moveInCycle = (d: number) => {
    const c = [...plan.cycle];
    const j = ci + d;
    if (ci < 0 || j < 0 || j >= c.length) return;
    [c[ci], c[j]] = [c[j], c[ci]];
    setCycle(c);
  };

  const remove = async () => {
    const ok = await ask({ title: `${w.name} löschen?`, text: 'Die Einheit verschwindet aus dem Plan und dem Zyklus. Der Verlauf bleibt.', ok: 'Löschen', danger: true });
    if (!ok) return;
    const p = getState().plan;
    await savePlan({ ...p, workouts: p.workouts.filter((x) => x.id !== w.id), cycle: p.cycle.filter((x) => x !== w.id) });
    go('plan', true);
  };

  const addItem = (exerciseId: string) => {
    setPicker(false);
    const ex = exById(getState().plan, exerciseId);
    save({ items: [...w.items, { exerciseId, sets: 2, repMin: 8, repMax: 12, startKg: ex.bodyweight ? null : 0, restSec: null, supersetWithNext: false, optional: false }] });
  };

  return (
    <div className="screen grad55">
      <div className="scroll" style={{ paddingBottom: 60 }}>
        <Header title={w.name} onBack={() => go('plan', true)} kicker="Einheit" />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <TextField label="Name" value={w.name} onCommit={(v) => v && save({ name: v })} />
        </div>

        <p className="lbl" style={{ marginTop: 18 }}>
          Zyklus
        </p>
        <Card>
          <Toggle first label="Im Zyklus" hint={ci >= 0 ? `Position ${ci + 1} von ${plan.cycle.length}` : 'nur über «Frei» wählbar'} on={ci >= 0} onChange={(v) => setCycle(v ? [...plan.cycle, w.id] : plan.cycle.filter((x) => x !== w.id), v ? {} : { optionalInCycle: false })} />
          {ci >= 0 && (
            <>
              <Toggle label="Optional im Zyklus" hint="mit «Überspringen» auf Home" on={w.optionalInCycle} onChange={(v) => save({ optionalInCycle: v })} />
              <div className="set" style={sep}>
                <span style={{ fontSize: 15, fontWeight: 600 }}>Reihenfolge</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="cb" disabled={ci === 0} onClick={() => moveInCycle(-1)} aria-label="Im Zyklus früher" style={{ border: 0, background: 'rgba(14,26,20,.06)' }}>
                    <Icon name="up" size={16} sw={2.2} />
                  </button>
                  <button className="cb" disabled={ci === plan.cycle.length - 1} onClick={() => moveInCycle(1)} aria-label="Im Zyklus später" style={{ border: 0, background: 'rgba(14,26,20,.06)' }}>
                    <Icon name="down" size={16} sw={2.2} />
                  </button>
                </div>
              </div>
            </>
          )}
        </Card>

        <p className="lbl" style={{ marginTop: 18 }}>
          Bild
        </p>
        <Card pad="12px">
          <ImageEditor
            file={w.image}
            focus={w.focus}
            customBase={`custom/einheit-${w.id}`}
            onChange={(file, focus) => save({ image: file, focus })}
            onFocus={(focus) => save({ focus })}
          />
        </Card>

        <p className="lbl" style={{ marginTop: 18 }}>
          Übungen · Beine immer am Schluss
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {w.items.map((it, i) => (
            <ItemCard
              key={`${it.exerciseId}-${i}`}
              it={it}
              i={i}
              w={w}
              plan={plan}
              sessions={sessions}
              onChange={(p) => setItem(i, p)}
              onMove={(d) => moveItem(i, d)}
              onRemove={() =>
                save({
                  items: keepPairs(
                    w.items,
                    w.items.filter((_, j) => j !== i),
                  ),
                })
              }
            />
          ))}
          <button className="btn2 a" onClick={() => setPicker(true)} style={{ background: 'rgba(14,26,20,.06)', justifyContent: 'center', height: 52, borderRadius: 20 }}>
            <Icon name="plus" size={18} /> Übung hinzufügen
          </button>
        </div>

        <button className="btn2 a" onClick={() => void remove()} style={{ marginTop: 22, background: C.downBg, color: C.down, justifyContent: 'center', width: '100%', height: 52 }}>
          <Icon name="trash" size={18} /> Einheit löschen
        </button>
      </div>
      {picker && <ExercisePicker onPick={addItem} onClose={() => setPicker(false)} exclude={w.items.map((x) => x.exerciseId)} />}
      {confirmNode}
    </div>
  );
}

/* ---------- Übung bearbeiten ---------- */

const STEPS = [0.5, 1, 1.25, 1.5, 2, 2.5, 5, 10];

export function ExerciseEdit({ id }: { id: string }) {
  const { plan, sessions } = useApp();
  const [confirmNode, ask] = useConfirm();
  const ex = plan.exercises.find((e) => e.id === id);
  if (!ex) return <Redirect to="plan" />;

  const save = (patch: Partial<Exercise>) => {
    const p = getState().plan;
    void savePlan({ ...p, exercises: p.exercises.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  };
  const usedIn = plan.workouts.filter((w) => w.items.some((it) => it.exerciseId === id));
  const hasHistory = sessions.some((s) => s.entries.some((e) => e.exerciseId === id));
  const muscles = [...new Set(plan.exercises.map((e) => e.muscle).filter(Boolean))];
  const stepIdx = Math.max(0, STEPS.indexOf(ex.stepKg));

  const remove = async () => {
    const ok = await ask({ title: `${baseName(ex)} löschen?`, text: 'Die Übung wird aus dem Katalog entfernt.', ok: 'Löschen', danger: true });
    if (!ok) return;
    const p = getState().plan;
    await savePlan({ ...p, exercises: p.exercises.filter((e) => e.id !== id) });
    go('plan', true);
  };

  return (
    <div className="screen grad55">
      <div className="scroll" style={{ paddingBottom: 60 }}>
        <Header title={baseName(ex)} onBack={() => (history.length > 1 ? history.back() : go('plan', true))} kicker="Übung" />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <TextField label="Name" value={ex.name} onCommit={(v) => v && save({ name: v })} />
          <TextField label="Kurzname" value={ex.short ?? ''} placeholder="für Pause und Verlauf" onCommit={(v) => save({ short: v || undefined })} />
          <TextField label="Muskel" value={ex.muscle} list="muscles" onCommit={(v) => save({ muscle: v })} />
          <datalist id="muscles">
            {muscles.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>

        <p className="lbl" style={{ marginTop: 18 }}>
          Gewicht
        </p>
        <Card>
          <Step
            first
            label="Gewichtsschritt"
            hint="für ± und «steigern»"
            value={fmtKg(ex.stepKg)}
            onDec={() => save({ stepKg: STEPS[Math.max(0, stepIdx - 1)] })}
            onInc={() => save({ stepKg: STEPS[Math.min(STEPS.length - 1, stepIdx + 1)] })}
          />
          {!ex.bodyweight && (
            <Step
              label="Grundgewicht"
              hint="leere Maschine · du loggst nur die Scheiben"
              value={fmtKg(ex.baseKg ?? 0)}
              onDec={() => save({ baseKg: roundKg(Math.max(0, (ex.baseKg ?? 0) - 2.5)) })}
              onInc={() => save({ baseKg: roundKg((ex.baseKg ?? 0) + 2.5) })}
              onEdit={(t) => {
                const v = parseKg(t);
                if (v != null) save({ baseKg: v });
              }}
            />
          )}
          <Toggle label="Körpergewicht" hint="nur Wdh., Zusatzgewicht optional" on={ex.bodyweight} onChange={(v) => save({ bodyweight: v })} />
        </Card>

        <p className="lbl" style={{ marginTop: 18 }}>
          Bild
        </p>
        <Card pad="12px">
          <ImageEditor file={ex.image} focus={ex.focus} customBase={`custom/${ex.id}`} onChange={(file, focus) => save({ image: file, focus })} onFocus={(focus) => save({ focus })} />
        </Card>

        <p style={{ margin: '16px 4px 0', fontSize: 13, fontWeight: 500, color: C.text2, lineHeight: 1.45 }}>
          {usedIn.length ? `Im Plan: ${usedIn.map((w) => w.name).join(', ')}` : 'In keiner Einheit.'}
          {hasHistory ? ' · hat Verlauf' : ''}
        </p>

        {!usedIn.length && !hasHistory && (
          <button className="btn2 a" onClick={() => void remove()} style={{ marginTop: 16, background: C.downBg, color: C.down, justifyContent: 'center', width: '100%', height: 52 }}>
            <Icon name="trash" size={18} /> Übung löschen
          </button>
        )}
      </div>
      {confirmNode}
    </div>
  );
}

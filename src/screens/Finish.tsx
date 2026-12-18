import { useEffect, useMemo, useState } from 'react';
import { SetFeedback } from '../components/SetFeedback';
import { BackupChip, PrimaryButton, Seg, Sheet, SheetHead } from '../components/ui';
import { Img } from '../components/Img';
import { go } from '../state/router';
import { confirmFinish, setFinishChoice } from '../state/store';
import { useGym } from '../state/useGym';
import { chapters, milestones } from '../lib/story';
import { finishImage } from '../lib/moments';
import { SHORT_LIMIT } from '../lib/program';
import { setCount, volume } from '../lib/sessions';
import { recommendFor } from '../lib/progression';
import { sessionRecords, type PersonalRecord } from '../lib/records';
import { exById } from '../lib/planUtil';
import { entryBaseKg, withTotals } from '../lib/machine';
import { baseName, fmtDateLong, fmtDateShort, fmtDuration, fmtKg, localDate, shortName } from '../lib/format';
import { deloadActive } from '../lib/deload';
import type { Change } from '../lib/active';
import type { Plan } from '../types';
import { C, TONE } from '../theme';

const tone = { ...TONE, new: TONE.hold };
const arrow = { up: '↑', down: '↓', hold: '→', new: '→' } as const;

function changeText(c: Change, plan: Plan, names: Record<string, string>): { title: string; sub: string } {
  const n = (id: string) => (plan.exercises.some((e) => e.id === id) ? shortName(exById(plan, id)) : (names[id] ?? id));
  if (c.kind === 'replace') return { title: `${n(c.from)} → ${n(c.to)}`, sub: 'Heute ersetzt. Soll das so bleiben?' };
  if (c.kind === 'skip') return { title: `${n(c.exerciseId)} übersprungen`, sub: 'Heute ausgelassen. Auch aus dem Plan nehmen?' };
  return { title: 'Reihenfolge geändert', sub: 'Heute anders trainiert. Soll das so bleiben?' };
}

/** Rekorde zählen mit Gesamtgewicht; bei Maschinen mit Grundgewicht steht «gesamt» dabei. */
function recordLabel(x: PersonalRecord, machine: boolean): string {
  const kg = `${fmtKg(x.kg)} kg${machine ? ' gesamt' : ''}`;
  if (x.kind === 'kg') return `Neu: ${kg} × ${x.reps}`;
  return x.kg ? `+${x.reps - x.prev} Wdh. bei ${kg}` : `+${x.reps - x.prev} Wdh. (${x.reps})`;
}

export function Finish() {
  const { basePlan, active, finish, sessions, plan, settings, history } = useGym();
  const [zoom, setZoom] = useState(false);
  const session = finish ? sessions.find((s) => s.id === finish.sessionId) : null;

  useEffect(() => {
    if (!finish || !session) go(active ? 'training' : '', true);
  }, [active, finish, session]);

  const next = useMemo(() => {
    if (!session) return [];
    const list = session.entries
      .filter((e) => e.sets.length)
      .map((e) => {
        const ex = exById(plan, e.exerciseId);
        const item = {
          exerciseId: e.exerciseId,
          sets: e.plannedSets ?? e.sets.length,
          repMin: e.repMin ?? 8,
          repMax: e.repMax ?? 12,
          startKg: null,
          restSec: null,
          supersetWithNext: false,
          optional: false,
        };
        const r = recommendFor(item, ex, history, { today: localDate() });
        return { id: e.exerciseId, name: baseName(ex), trend: r.trend, kg: r.kg, bw: ex.bodyweight };
      });
    const rank = { up: 0, down: 1, hold: 2, new: 3 } as const;
    return list.sort((a, b) => rank[a.trend] - rank[b.trend]);
  }, [session, plan, history]);

  const unlocked = useMemo(() => {
    if (!session) return [];
    const before = milestones(
      basePlan,
      sessions.filter((s) => s.id !== session.id),
    );
    return milestones(basePlan, sessions).filter((r, i) => r.value >= r.target && before[i].value < r.target);
  }, [basePlan, sessions, session]);
  const chapter = useMemo(() => chapters(plan, sessions).findIndex((c) => c.at(-1)?.id === session?.id) + 1, [plan, sessions, session]);

  // Statistik mit Gesamtgewicht (Scheiben + Grundgewicht der Maschine)
  const totals = useMemo(() => withTotals(sessions, plan), [sessions, plan]);
  const totalSession = session ? (totals.find((s) => s.id === session.id) ?? null) : null;
  const records = useMemo(() => (totalSession ? sessionRecords(totals, totalSession) : []), [totals, totalSession]);
  const onMachine = (id: string) => !!session?.entries.some((e) => e.exerciseId === id && entryBaseKg(e, exById(plan, id)) > 0);

  if (!finish || !session) return <div className="screen plain" />;

  const art = finishImage(session, sessions, plan.finishImage);
  const workout = plan.workouts.find((w) => w.id === session.workoutId);
  const actionable = next.filter((x) => x.trend === 'up' || x.trend === 'down');
  const shown = [...actionable, ...next.filter((x) => x.trend !== 'up' && x.trend !== 'down').slice(0, Math.max(0, 3 - actionable.length))];
  const rest = next.length - shown.length;
  const restAllHold = next.slice(shown.length).every((x) => x.trend === 'hold' || x.trend === 'new');

  const done = async () => {
    await confirmFinish();
    go('', true);
  };

  return (
    <div className="screen plain">
      <div className="scroll" style={{ padding: 0 }}>
        <Img
          file={art}
          className={session.partial ? 'finish-early' : 'finish-full'}
          pos={session.partial ? 'center 15%' : 'center top'}
          as="div"
          style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 'calc(354px + var(--off))' }}
        >
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: 125,
              background: `linear-gradient(180deg, rgba(244,241,231,0) 0%, ${C.bg} 64%)`,
            }}
          />
        </Img>

        <button
          className="a"
          aria-label="Abschlussbild vergrössern"
          onClick={() => setZoom(true)}
          style={{ position: 'relative', display: 'block', width: '100%', height: 'calc(300px + var(--off))' }}
        />
        <div className="finish-actions">
          {!session.partial && (
            <span className="finish-check" aria-hidden="true">
              ✓
            </span>
          )}
          <SetFeedback undo={finish.undo} />
        </div>
        <div style={{ position: 'relative', padding: '0 20px 120px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: C.text2 }}>
              {fmtDateLong(session.date)}
              {session.short && ' · Verkürzt'}
              {session.gymName && ' · ' + session.gymName}
            </span>
            <h1 style={{ margin: 0, fontSize: 30, lineHeight: 1.1, fontWeight: 700, letterSpacing: -1 }}>
              {workout?.name ?? session.workoutName} {session.partial ? 'beendet' : 'erledigt'}
            </h1>
          </div>

          {session.partial && (
            <div className="info-note">
              {session.short && session.durationSec === SHORT_LIMIT && '45 Minuten erreicht. '}
              {setCount(session) === 0
                ? 'Heute war ein kurzer Versuch. Morgen ist ein neuer Tag.'
                : setCount(session) === 1
                  ? 'Ein Satz geschafft. Auch der zählt. Gönn dir eine Pause.'
                  : `${setCount(session)} Sätze geschafft. Die zählen. Gönn dir eine Pause.`}
            </div>
          )}
          {!session.partial && session.short && session.durationSec === SHORT_LIMIT && (
            <div className="info-note">45 Minuten erreicht. Alle bestätigten Sätze sind gespeichert.</div>
          )}
          {(chapter > 0 || unlocked.length > 0) && (
            <div className="next-chapter">
              {chapter > 0 && <b>Kapitel {String(chapter).padStart(2, '0')} abgeschlossen</b>}
              {unlocked.map((r) => (
                <b key={r.file} className="new-art">
                  <Img file={r.file} pos="center 20%" />
                  {r.title} freigeschaltet
                </b>
              ))}
              <small>{unlocked.length ? 'Wähle dein neues Titelbild unter Verlauf → Galerie.' : 'Dein Rückblick ist unter Verlauf → Zyklus bereit.'}</small>
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            {[
              ['Dauer', fmtDuration(session.durationSec ?? 0)],
              ['Volumen kg', String(volume(totalSession ?? session))],
              ['Sätze', String(setCount(session))],
            ].map(([label, value]) => (
              <div key={label} className="g" style={{ borderRadius: 22, padding: 12, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: C.text2 }}>{label}</span>
                <span className="dot" style={{ fontSize: value.length > 5 ? 24 : 28 }}>
                  {value}
                </span>
              </div>
            ))}
          </div>

          {records.length > 0 && (
            <div className="g" style={{ borderRadius: 26, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>{records.length === 1 ? 'Neuer Rekord' : `${records.length} neue Rekorde`}</span>
              {records.map((x) => (
                <div key={x.exerciseId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {shortName(exById(plan, x.exerciseId))}
                  </span>
                  <span className="chip" style={{ ...TONE.up, padding: '4px 10px', flexShrink: 0 }}>
                    {recordLabel(x, onMachine(x.exerciseId))}
                  </span>
                </div>
              ))}
            </div>
          )}

          {session.deload ? (
            <div className="g" style={{ borderRadius: 26, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>Leichte Woche</span>
              <span style={{ fontSize: 13, fontWeight: 500, color: C.text2, lineHeight: 1.4 }}>
                {settings.deloadUntil && deloadActive(settings, localDate())
                  ? `Bis ${fmtDateShort(settings.deloadUntil)} bleibt es leicht. Danach geht es mit den gewohnten Gewichten weiter.`
                  : 'Ab der nächsten Einheit gelten wieder die vollen Sätze und die gewohnten Gewichte.'}
              </span>
            </div>
          ) : (
            next.length > 0 && (
              <div className="g" style={{ borderRadius: 26, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <span style={{ fontSize: 15, fontWeight: 700 }}>Nächstes Mal</span>
                {shown.map((x) => (
                  <div key={x.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontSize: 14, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.name}</span>
                    <span className="chip" style={{ ...tone[x.trend], padding: '4px 10px' }}>
                      {arrow[x.trend]} {x.kg ? `${fmtKg(x.kg)} kg` : x.bw ? 'ohne Zusatz' : 'Gewicht wählen'}
                    </span>
                  </div>
                ))}
                {rest > 0 && (
                  <span style={{ fontSize: 12, fontWeight: 500, color: C.text3 }}>
                    + {rest} weitere {restAllHold ? 'halten' : ''}
                  </span>
                )}
              </div>
            )
          )}

          {finish.changes.map((c) => {
            const t = changeText(c, plan, finish.names);
            return (
              <div key={c.id} className="g" style={{ borderRadius: 26, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontSize: 15, fontWeight: 700 }}>{t.title}</span>
                  <span style={{ fontSize: 13, fontWeight: 500, color: C.text2 }}>{t.sub}</span>
                </div>
                <Seg
                  label="Änderung übernehmen"
                  value={finish.choices[c.id] ?? 'today'}
                  options={[
                    { v: 'today', label: 'Nur heute' },
                    { v: 'plan', label: 'Im Plan speichern' },
                  ]}
                  onChange={(v) => void setFinishChoice(c.id, v)}
                />
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ position: 'absolute', left: 20, right: 20, top: 'var(--top)', display: 'flex', justifyContent: 'flex-end' }}>
        <BackupChip />
      </div>

      {zoom && (
        <Sheet label="Abschlussbild" onClose={() => setZoom(false)}>
          <SheetHead title={session.partial ? 'Zeit zum Durchatmen' : 'Geschafft!'} onClose={() => setZoom(false)} />
          <Img file={art} pos="center" style={{ height: '65dvh', borderRadius: 22, backgroundSize: 'contain', backgroundColor: C.ink }} />
        </Sheet>
      )}
      <div className="bottom">
        <PrimaryButton onClick={() => void done()}>Fertig</PrimaryButton>
      </div>
    </div>
  );
}

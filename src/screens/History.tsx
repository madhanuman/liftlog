import { useMemo, useState, type CSSProperties } from 'react';
import { Gallery, Journey } from './Journey';
import { comparable, recordMatrix, highlights } from '../lib/insights';
import { Nav, Seg } from '../components/ui';
import { Img } from '../components/Img';
import { go } from '../state/router';
import { useGym } from '../state/useGym';
import { currentBaseKg, withTotals } from '../lib/machine';
import { bestSet, exercisesWithHistory, plannedCount, doneEntries, setCount, sortSessionsDesc, strengthSeries } from '../lib/sessions';
import { evaluate, rangeOf } from '../lib/progression';
import { exById, workoutLook } from '../lib/planUtil';
import { fmtDateRel, fmtKg, localDate, monthShort, shortName } from '../lib/format';
import type { Session } from '../types';
import { C, TONE } from '../theme';

function sessionTrend(s: Session): { label: string; style: CSSProperties } {
  if (s.deload) return { label: 'Leicht', style: TONE.hold };
  let up = 0;
  let down = 0;
  for (const e of s.entries) {
    if (!e.sets.length) continue;
    const t = evaluate(
      e.sets.filter((x) => !x.excluded),
      rangeOf(e, { sets: e.sets.length, repMin: 0, repMax: 99 }),
    );
    if (t === 'up') up++;
    if (t === 'down') down++;
  }
  if (up) return { label: `↑ ${up}`, style: TONE.up };
  if (down) return { label: `↓ ${down}`, style: TONE.down };
  return { label: '→', style: TONE.hold };
}

export function History() {
  const { plan, sessions, history, gym } = useGym();
  const [tab, setTab] = useState<'strength' | 'cycle' | 'gallery'>('strength');
  const [loadMode, setLoadMode] = useState<'added' | 'body'>('body');
  const exIds = useMemo(() => exercisesWithHistory(history), [history]);
  const [sel, setSel] = useState<string | null>(null);
  const cur = sel && exIds.includes(sel) ? sel : exIds[0];
  // Statistik mit Gesamtgewicht (Scheiben + Grundgewicht der Maschine)
  const ex = cur ? exById(plan, cur) : null;
  const machineBase = currentBaseKg(ex ?? undefined);
  const added = ex?.bodyweight && loadMode === 'added';
  const totals = useMemo(() => withTotals(history, plan), [history, plan]);
  const eligible = useMemo(() => comparable(totals, ex?.bodyweight ? loadMode : 'load'), [totals, ex, loadMode]);
  const series = useMemo(() => (cur ? strengthSeries(eligible, cur, 8, !!added) : []), [eligible, cur, added]);
  const list = useMemo(() => sortSessionsDesc(sessions), [sessions]);
  const today = localDate();
  const { progress, stalled } = useMemo(() => highlights(plan, history, totals, today), [plan, history, totals, today]);
  const byKg = !ex?.bodyweight || added;
  const vals = series.map((p) => p.value);
  const max = Math.max(...vals, 0);
  const min = Math.min(...vals) * 0.85;
  const best = useMemo(() => (cur ? bestSet(eligible, cur) : null), [eligible, cur]);
  // Veränderung über die gezeigten Einheiten: Kraft in %, bei Körpergewicht in Wdh.
  const delta = vals.length > 1 ? (byKg ? Math.round((vals[vals.length - 1] / vals[0] - 1) * 100) : vals[vals.length - 1] - vals[0]) : null;
  const fmtVal = (v: number) => (added ? fmtKg(v) : byKg ? String(Math.round(v)) : String(v));
  const months = [...new Set(series.map((p) => monthShort(p.date)))];
  const unit = byKg ? '%' : 'Wdh.';

  return (
    <div className="screen grad55">
      <div className="scroll" style={{ padding: 'var(--top) 0 128px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 20px' }}>
          <h1 style={{ margin: 0, fontSize: 30, lineHeight: 1.1, fontWeight: 700, letterSpacing: -1 }}>Verlauf</h1>
          <span className="chip g">{tab === 'strength' ? (gym?.name ?? 'Stammgym') : 'Alle Gyms'}</span>
        </div>

        <div style={{ padding: '16px 20px 0' }}>
          <Seg
            label="Ansicht"
            value={tab}
            onChange={setTab}
            options={[
              { v: 'strength', label: 'Kraft' },
              { v: 'cycle', label: 'Zyklus' },
              { v: 'gallery', label: 'Galerie' },
            ]}
          />
        </div>
        {tab === 'cycle' ? (
          <Journey />
        ) : tab === 'gallery' ? (
          <Gallery />
        ) : (
          <>
            {exIds.length > 0 && (
              <div className="hscroll" style={{ display: 'flex', gap: 8, padding: '16px 20px 4px' }}>
                {exIds.map((id) => {
                  const on = id === cur;
                  return (
                    <button
                      key={id}
                      className="pick"
                      aria-pressed={on}
                      onClick={() => setSel(id)}
                      style={
                        on
                          ? { background: C.ink, color: C.white, border: 0 }
                          : { background: 'rgba(255,255,255,.62)', color: C.ink, border: '1px solid rgba(255,255,255,.9)' }
                      }
                    >
                      {shortName(exById(plan, id))}
                    </button>
                  );
                })}
              </div>
            )}

            <div style={{ padding: '12px 20px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
              {ex?.bodyweight && (
                <Seg
                  label="Belastung"
                  value={loadMode}
                  onChange={setLoadMode}
                  options={[
                    { v: 'body', label: 'Körpergewicht' },
                    { v: 'added', label: 'Zusatzgewicht' },
                  ]}
                />
              )}
              {ex && best ? (
                <div
                  className="g"
                  style={{ borderRadius: 28, padding: 16, display: 'flex', flexDirection: 'column', gap: 14, boxShadow: '0 10px 40px rgba(14,26,20,.06)' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Img file={ex.image} focus={ex.focus} style={{ width: 52, height: 52, borderRadius: 999, flexShrink: 0 }} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1, minWidth: 0 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: C.text2 }}>Bester Satz</span>
                      <span style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                        <span className="dot" style={{ fontSize: 32 }}>
                          {byKg ? fmtKg(best.kg ?? 0) : best.reps}
                        </span>
                        <span style={{ fontSize: 14, fontWeight: 600, color: C.text2 }}>{byKg ? `kg × ${best.reps}` : 'Wdh.'}</span>
                      </span>
                    </div>
                    {delta != null && (
                      <span className="chip" style={delta > 0 ? TONE.up : delta < 0 ? TONE.down : TONE.hold}>
                        {delta > 0 ? '↑' : delta < 0 ? '↓' : '→'} {Math.abs(delta)} {unit}
                      </span>
                    )}
                  </div>

                  <div
                    role="img"
                    aria-label={`${shortName(ex)}: ${added ? 'Zusatzgewicht' : byKg ? 'geschätztes Maximum' : 'beste Wdh.'} der letzten ${series.length} Einheiten, zuletzt ${fmtVal(vals[vals.length - 1])}${byKg ? ' kg' : ' Wdh.'}`}
                    style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 150, paddingTop: 8, borderTop: '1px solid rgba(14,26,20,.08)' }}
                  >
                    {Array.from({ length: Math.max(0, 8 - series.length) }, (_, i) => (
                      <div key={`e${i}`} style={{ flex: 1 }} />
                    ))}
                    {series.map((p, i) => {
                      const lastBar = i === series.length - 1;
                      const v = vals[i];
                      const h = max === min ? 104 : Math.round(16 + ((v - min) / (max - min)) * 88);
                      return (
                        <button
                          key={p.sessionId}
                          className="a"
                          aria-label={`${fmtDateRel(p.date)}: ${added ? `+${fmtKg(p.kg)} kg × ${p.reps}` : byKg ? `${fmtKg(p.kg)} kg × ${p.reps}, Maximum ca. ${fmtVal(v)} kg` : p.reps + ' Wdh.'}`}
                          onClick={() => go(`verlauf/${p.sessionId}`)}
                          style={{
                            flex: 1,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            gap: 6,
                            height: '100%',
                          }}
                        >
                          <span style={{ fontSize: 11, fontWeight: 700, color: C.ink2 }}>{lastBar ? fmtVal(v) : ''}</span>
                          <span
                            style={{
                              display: 'block',
                              width: '100%',
                              height: h,
                              borderRadius: 10,
                              background: lastBar ? C.lime : 'rgba(14,26,20,.14)',
                              ...(lastBar ? { outline: `2px solid ${C.ink}`, outlineOffset: -2 } : {}),
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 600, color: C.text3 }}>
                    {months.map((m) => (
                      <span key={m}>{m}</span>
                    ))}
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 500, color: C.text3, marginTop: -8 }}>
                    {added
                      ? 'Höchstes Zusatzgewicht pro Einheit.'
                      : byKg
                        ? 'Geschätztes Maximum (1RM) aus kg × Wdh.'
                        : 'Beste Wiederholungen ohne Zusatzgewicht.'}
                    {byKg && machineBase > 0 ? ` Gesamtgewicht mit ${fmtKg(machineBase)} kg Grundgewicht der Maschine.` : ''}
                  </span>
                </div>
              ) : (
                <div className="g" style={{ borderRadius: 24, padding: '18px 16px', fontSize: 14, fontWeight: 500, color: C.text2 }}>
                  Noch keine vergleichbaren Sätze für diese Auswahl.
                </div>
              )}

              {cur && byKg && best && (
                <div className="insights g">
                  <h2>Rekorde in kg</h2>
                  <p>Höchstes {added ? 'Zusatzgewicht' : 'Gewicht'} für mindestens so viele Wiederholungen</p>
                  <div className="matrix">
                    {recordMatrix(eligible, cur).map((p) => (
                      <div key={p.min}>
                        <small>× {p.min}</small>
                        <b>{p.kg ? fmtKg(p.kg) : '–'}</b>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {(progress || stalled.length > 0) && (
                <div className="insights g">
                  {progress && (
                    <>
                      <small>Grösstes Plus im geschätzten 1RM · 8 Wochen</small>
                      <button className="a between" onClick={() => setSel(progress.ex.id)}>
                        <b>{shortName(progress.ex)}</b>
                        <span className="chip" style={TONE.up}>
                          +{progress.pct} %
                        </span>
                      </button>
                    </>
                  )}
                  {stalled.length > 0 && <p>Seit 3 Einheiten ohne Plus · {stalled.map((e) => shortName(e)).join(', ')}</p>}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 6 }}>
                <span style={{ fontSize: 16, fontWeight: 700 }}>Einheiten</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: C.text2 }}>{list.length} gesamt</span>
              </div>

              {list.map((s) => {
                const w = plan.workouts.find((x) => x.id === s.workoutId);
                const look = workoutLook(plan, s.workoutId);
                const t = sessionTrend(s);
                const done = doneEntries(s).length;
                const total = plannedCount(s, plan);
                const parts = [fmtDateRel(s.date)];
                if (s.short) parts.push('Verkürzt');
                if (s.gymName) parts.push(s.gymName);
                if (s.durationSec) parts.push(`${Math.max(1, Math.round(s.durationSec / 60))} Min`);
                parts.push(`${setCount(s)} Sätze`);
                if (done < total) parts.push(`${done} von ${total}`);
                return (
                  <button
                    key={s.id}
                    className="g a"
                    onClick={() => go(`verlauf/${s.id}`)}
                    style={{
                      borderRadius: 24,
                      padding: '10px 14px 10px 10px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      textAlign: 'left',
                      width: '100%',
                    }}
                  >
                    <Img file={look.image} focus={look.focus} style={{ width: 52, height: 52, borderRadius: 18, flexShrink: 0 }} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1, minWidth: 0 }}>
                      <span style={{ fontSize: 15, fontWeight: 700 }}>{w?.name ?? s.workoutName ?? s.workoutId}</span>
                      <span style={{ fontSize: 13, fontWeight: 500, color: C.text2 }}>{parts.join(' · ')}</span>
                    </div>
                    <span className="chip" style={{ ...t.style, padding: '4px 10px', fontSize: 12 }}>
                      {t.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
      <Nav active="verlauf" />
    </div>
  );
}

import { useMemo, useState, type CSSProperties } from 'react';
import { Nav } from '../components/ui';
import { Img } from '../components/Img';
import { go } from '../state/router';
import { useApp } from '../state/store';
import { bestSet, exercisesWithHistory, plannedCount, doneEntries, setCount, sortSessionsDesc, topSeries } from '../lib/sessions';
import { evaluate } from '../lib/progression';
import { exById } from '../lib/planUtil';
import { fmtDateRel, fmtKg, monthShort, shortName } from '../lib/format';
import type { Session } from '../types';

function sessionTrend(s: Session): { label: string; style: CSSProperties } {
  let up = 0;
  let down = 0;
  for (const e of s.entries) {
    if (!e.sets.length) continue;
    const t = evaluate(e.sets, { sets: e.plannedSets ?? e.sets.length, repMin: e.repMin ?? 0, repMax: e.repMax ?? 99 });
    if (t === 'up') up++;
    if (t === 'down') down++;
  }
  if (up) return { label: `↑ ${up}`, style: { background: '#D6FF3D' } };
  if (down) return { label: `↓ ${down}`, style: { background: '#FFE1D1', color: '#A33A0C' } };
  return { label: '→', style: { background: 'rgba(14,26,20,.06)', color: '#3E4D45' } };
}

export function History() {
  const { plan, sessions } = useApp();
  const exIds = useMemo(() => exercisesWithHistory(sessions), [sessions]);
  const [sel, setSel] = useState<string | null>(null);
  const cur = sel && exIds.includes(sel) ? sel : exIds[0];
  const series = useMemo(() => (cur ? topSeries(sessions, cur, 8) : []), [sessions, cur]);
  const list = useMemo(() => sortSessionsDesc(sessions), [sessions]);

  const ex = cur ? exById(plan, cur) : null;
  const byKg = series.some((p) => p.kg > 0);
  const vals = series.map((p) => (byKg ? p.kg : p.reps));
  const max = Math.max(...vals, 0);
  const min = Math.min(...vals) * 0.8;
  const best = useMemo(() => {
    if (!cur) return null;
    if (byKg) return bestSet(sessions, cur);
    let reps = 0;
    for (const s of sessions) for (const e of s.entries) if (e.exerciseId === cur) for (const x of e.sets) reps = Math.max(reps, x.reps);
    return { kg: 0, reps };
  }, [sessions, cur, byKg]);
  const delta = vals.length > 1 ? Math.round((vals[vals.length - 1] - vals[0]) * 100) / 100 : null;
  const months = [...new Set(series.map((p) => monthShort(p.date)))];
  const unit = byKg ? 'kg' : 'Wdh.';

  return (
    <div className="screen grad55">
      <div className="scroll" style={{ padding: 'var(--top) 0 128px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 20px' }}>
          <h1 style={{ margin: 0, fontSize: 30, lineHeight: 1.1, fontWeight: 700, letterSpacing: -1 }}>Verlauf</h1>
          <span className="chip g">Letzte 8 Einheiten</span>
        </div>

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
                  style={on ? { background: '#0E1A14', color: '#FFFFFF', border: 0 } : { background: 'rgba(255,255,255,.62)', color: '#0E1A14', border: '1px solid rgba(255,255,255,.9)' }}
                >
                  {shortName(exById(plan, id))}
                </button>
              );
            })}
          </div>
        )}

        <div style={{ padding: '12px 20px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {ex && best ? (
            <div className="g" style={{ borderRadius: 28, padding: 16, display: 'flex', flexDirection: 'column', gap: 14, boxShadow: '0 10px 40px rgba(14,26,20,.06)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Img file={ex.image} focus={ex.focus} style={{ width: 52, height: 52, borderRadius: 999, flexShrink: 0 }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#56655C' }}>Bester Satz</span>
                  <span style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                    <span className="dot" style={{ fontSize: 32 }}>
                      {byKg ? fmtKg(best.kg ?? 0) : best.reps}
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 600, color: '#56655C' }}>{byKg ? `kg × ${best.reps}` : 'Wdh.'}</span>
                  </span>
                </div>
                {delta != null && (
                  <span className="chip" style={delta > 0 ? { background: '#D6FF3D' } : delta < 0 ? { background: '#FFE1D1', color: '#A33A0C' } : { background: 'rgba(14,26,20,.06)', color: '#3E4D45' }}>
                    {delta > 0 ? '↑' : delta < 0 ? '↓' : '→'} {fmtKg(Math.abs(delta))} {unit}
                  </span>
                )}
              </div>

              <div
                role="img"
                aria-label={`${shortName(ex)}: Topsatz der letzten ${series.length} Einheiten, zuletzt ${byKg ? fmtKg(vals[vals.length - 1]) + ' kg' : vals[vals.length - 1] + ' Wdh.'}`}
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
                      aria-label={`${fmtDateRel(p.date)}: ${byKg ? fmtKg(p.kg) + ' kg × ' + p.reps : p.reps + ' Wdh.'}`}
                      onClick={() => go(`verlauf/${p.sessionId}`)}
                      style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 6, height: '100%' }}
                    >
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#3E4D45' }}>{lastBar ? (byKg ? fmtKg(v) : v) : ''}</span>
                      <span
                        style={{
                          display: 'block',
                          width: '100%',
                          height: h,
                          borderRadius: 10,
                          background: lastBar ? '#D6FF3D' : 'rgba(14,26,20,.14)',
                          ...(lastBar ? { outline: '2px solid #0E1A14', outlineOffset: -2 } : {}),
                        }}
                      />
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 600, color: '#6E7D74' }}>
                {months.map((m) => (
                  <span key={m}>{m}</span>
                ))}
              </div>
            </div>
          ) : (
            <div className="g" style={{ borderRadius: 24, padding: '18px 16px', fontSize: 14, fontWeight: 500, color: '#56655C' }}>Noch kein Verlauf. Nach dem ersten Training siehst du hier deine Topsätze.</div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 6 }}>
            <span style={{ fontSize: 16, fontWeight: 700 }}>Einheiten</span>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#56655C' }}>{list.length} gesamt</span>
          </div>

          {list.map((s) => {
            const w = plan.workouts.find((x) => x.id === s.workoutId);
            const t = sessionTrend(s);
            const done = doneEntries(s).length;
            const total = plannedCount(s, plan);
            const parts = [fmtDateRel(s.date)];
            if (s.durationSec) parts.push(`${Math.max(1, Math.round(s.durationSec / 60))} Min`);
            parts.push(`${setCount(s)} Sätze`);
            if (done < total) parts.push(`${done} von ${total}`);
            return (
              <button key={s.id} className="g a" onClick={() => go(`verlauf/${s.id}`)} style={{ borderRadius: 24, padding: '10px 14px 10px 10px', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', width: '100%' }}>
                <Img file={w?.image} focus={w?.focus} style={{ width: 52, height: 52, borderRadius: 18, flexShrink: 0 }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 15, fontWeight: 700 }}>{w?.name ?? s.workoutName ?? s.workoutId}</span>
                  <span style={{ fontSize: 13, fontWeight: 500, color: '#56655C' }}>{parts.join(' · ')}</span>
                </div>
                <span className="chip" style={{ ...t.style, padding: '4px 10px', fontSize: 12 }}>
                  {t.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <Nav active="verlauf" />
    </div>
  );
}

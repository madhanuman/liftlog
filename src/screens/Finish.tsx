import { useEffect, useMemo } from 'react';
import { BackupChip, PrimaryButton, Seg } from '../components/ui';
import { Img } from '../components/Img';
import { go } from '../state/router';
import { confirmFinish, setFinishChoice, useApp } from '../state/store';
import { setCount, volume } from '../lib/sessions';
import { recommend } from '../lib/progression';
import { exById } from '../lib/planUtil';
import { baseName, fmtDateLong, fmtDuration, fmtKg, shortName } from '../lib/format';
import type { Change } from '../lib/active';
import type { Plan } from '../types';

const tone = {
  up: { background: '#D6FF3D' },
  hold: { background: 'rgba(14,26,20,.06)', color: '#3E4D45' },
  new: { background: 'rgba(14,26,20,.06)', color: '#3E4D45' },
  down: { background: '#FFE1D1', color: '#A33A0C' },
} as const;
const arrow = { up: '↑', down: '↓', hold: '→', new: '→' } as const;

function changeText(c: Change, plan: Plan, names: Record<string, string>): { title: string; sub: string } {
  const n = (id: string) => (plan.exercises.some((e) => e.id === id) ? shortName(exById(plan, id)) : names[id] ?? id);
  if (c.kind === 'replace') return { title: `${n(c.from)} → ${n(c.to)}`, sub: 'Heute ersetzt. Soll das so bleiben?' };
  if (c.kind === 'skip') return { title: `${n(c.exerciseId)} übersprungen`, sub: 'Heute ausgelassen. Auch aus dem Plan nehmen?' };
  return { title: 'Reihenfolge geändert', sub: 'Heute anders trainiert. Soll das so bleiben?' };
}

export function Finish() {
  const { finish, sessions, plan } = useApp();
  const session = finish ? sessions.find((s) => s.id === finish.sessionId) : null;

  useEffect(() => {
    if (!finish || !session) go('', true);
  }, [finish, session]);

  const next = useMemo(() => {
    if (!session) return [];
    const list = session.entries
      .filter((e) => e.sets.length)
      .map((e) => {
        const ex = exById(plan, e.exerciseId);
        const item = { exerciseId: e.exerciseId, sets: e.plannedSets ?? e.sets.length, repMin: e.repMin ?? 8, repMax: e.repMax ?? 12, startKg: null, restSec: null, supersetWithNext: false, optional: false };
        const r = recommend(item, ex, { date: session.date, sessionId: session.id, sets: e.sets });
        return { id: e.exerciseId, name: baseName(ex), trend: r.trend, kg: r.kg, bw: ex.bodyweight };
      });
    const rank = { up: 0, down: 1, hold: 2, new: 3 } as const;
    return list.sort((a, b) => rank[a.trend] - rank[b.trend]);
  }, [session, plan]);

  if (!finish || !session) return <div className="screen plain" />;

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
        <Img file={plan.finishImage} pos="center 22%" as="div" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 'calc(330px + var(--off))' }}>
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 170, background: 'linear-gradient(180deg, rgba(244,241,231,0) 0%, #F4F1E7 92%)' }} />
        </Img>

        <div style={{ position: 'relative', padding: 'calc(250px + var(--off)) 20px 120px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#56655C' }}>{fmtDateLong(session.date)}</span>
            <h1 style={{ margin: 0, fontSize: 30, lineHeight: 1.1, fontWeight: 700, letterSpacing: -1 }}>
              {workout?.name ?? session.workoutName} {session.partial ? 'beendet' : 'erledigt'}
            </h1>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            {[
              ['Dauer', fmtDuration(session.durationSec ?? 0)],
              ['Volumen kg', String(volume(session))],
              ['Sätze', String(setCount(session))],
            ].map(([label, value]) => (
              <div key={label} className="g" style={{ borderRadius: 22, padding: 12, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: '#56655C' }}>{label}</span>
                <span className="dot" style={{ fontSize: value.length > 5 ? 24 : 28 }}>
                  {value}
                </span>
              </div>
            ))}
          </div>

          {next.length > 0 && (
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
                <span style={{ fontSize: 12, fontWeight: 500, color: '#6E7D74' }}>
                  + {rest} weitere {restAllHold ? 'halten' : ''}
                </span>
              )}
            </div>
          )}

          {finish.changes.map((c) => {
            const t = changeText(c, plan, finish.names);
            return (
              <div key={c.id} className="g" style={{ borderRadius: 26, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontSize: 15, fontWeight: 700 }}>{t.title}</span>
                  <span style={{ fontSize: 13, fontWeight: 500, color: '#56655C' }}>{t.sub}</span>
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

      <div className="bottom">
        <PrimaryButton onClick={() => void done()}>Fertig</PrimaryButton>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { Redirect } from '../components/ui';
import { Img } from '../components/Img';
import { go } from '../state/router';
import { getState, laterCurrent, replaceCurrent, savePlan, skipCurrent } from '../state/store';
import { useGym } from '../state/useGym';
import { currentIndex, currentItem, currentPair } from '../lib/active';
import { lastPerformance, workingKg } from '../lib/progression';
import { exById, uniqueId } from '../lib/planUtil';
import { RELATED } from '../lib/catalog';
import { fmtKg, listName, shortName } from '../lib/format';
import { sortSessionsDesc } from '../lib/sessions';
import type { Exercise } from '../types';
import { C } from '../theme';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// Optionale Präferenz aus dem jeweils geladenen Plan.
function replaceRank(ex: Exercise) {
  return 'replaceRank' in ex && typeof ex.replaceRank === 'number' ? ex.replaceRank : 0;
}

export function Replace() {
  const { active, plan, history:sessions, settings } = useGym();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);

  const it = active ? currentItem(active) : null;
  const ex = it ? exById(plan, it.exerciseId) : null;

  const lastLabel = (id: string) => {
    const l = lastPerformance(sessions, exById(plan, id));
    if (!l) return 'Neu · Startgewicht wählen';
    const kg = workingKg(l.sets);
    const reps = Math.max(...l.sets.filter((s) => (s.kg ?? null) === kg).map((s) => s.reps));
    return kg ? `zuletzt ${fmtKg(kg)} kg × ${reps}` : `zuletzt ${reps} Wdh.`;
  };

  const used = new Set(active?.items.map((x) => x.exerciseId) ?? []);
  const recency = useMemo(() => {
    const m = new Map<string, number>();
    sortSessionsDesc(sessions).forEach((s, i) => s.entries.forEach((e) => !m.has(e.exerciseId) && m.set(e.exerciseId, i)));
    return m;
  }, [sessions]);

  const { same, similar } = useMemo(() => {
    if (!ex) return { same: [] as Exercise[], similar: [] as Exercise[] };
    const pool = plan.exercises.filter((e) => e.id !== ex.id && !used.has(e.id));
    const byRecency = (a: Exercise, b: Exercise) =>
      replaceRank(a) - replaceRank(b) || (recency.get(a.id) ?? 1e9) - (recency.get(b.id) ?? 1e9) || a.name.localeCompare(b.name, 'de');
    if (q.trim())
      return { same: pool.filter((e) => norm(e.name + ' ' + (e.short ?? '') + ' ' + e.muscle).includes(norm(q.trim()))).sort(byRecency), similar: [] };
    const rel = RELATED[ex.muscle] ?? [];
    return {
      same: pool.filter((e) => e.muscle === ex.muscle).sort(byRecency),
      similar: pool.filter((e) => rel.includes(e.muscle)).sort((a, b) => rel.indexOf(a.muscle) - rel.indexOf(b.muscle) || byRecency(a, b)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.exercises, ex, q, recency, active?.items]);
  const options = [...same, ...similar];

  if (!active || !it || !ex) return <Redirect to="training" />;

  const idx = currentIndex(active);
  const chosen = options.find((o) => o.id === sel) ?? (q.trim() ? null : options[0] ?? null);
  const name = shortName(ex);
  const partner = currentPair(active)?.members.find((member) => member.key !== it.key);
  const exact = plan.exercises.some((e) => norm(e.name) === norm(q.trim()));

  const create = async () => {
    const title = q.trim();
    if (!title) return;
    const id = uniqueId(title, getState().plan.exercises.map((e) => e.id));
    const e: Exercise = { id, name: title, muscle: ex.muscle, image: null, stepKg: settings.defaultStepKg, bodyweight: false, custom: true };
    await savePlan({ ...getState().plan, exercises: [...getState().plan.exercises, e] });
    setQ('');
    setSel(id);
  };

  const row = (o: Exercise) => {
    const on = chosen?.id === o.id;
    return (
      <button
        key={o.id}
        className="row"
        onClick={() => setSel(o.id)}
        aria-pressed={on}
        style={on ? { background: C.white, border: `2px solid ${C.ink}`, flexShrink: 0 } : { background: 'rgba(255,255,255,.55)', border: '2px solid transparent', flexShrink: 0 }}
      >
        <Img file={o.image} focus={o.focus} style={{ width: 56, height: 56, borderRadius: 18, flexShrink: 0 }} />
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1, minWidth: 0 }}>
          <span style={{ fontSize: 15, fontWeight: 700 }}>{listName(o, plan.exercises)}</span>
          <span style={{ fontSize: 13, fontWeight: 500, color: C.text2 }}>{lastLabel(o.id)}</span>
        </span>
        <span
          aria-hidden="true"
          style={{ width: 28, height: 28, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxSizing: 'border-box', ...(on ? { background: C.lime } : { border: '2px solid rgba(14,26,20,.2)' }) }}
        >
          {on && <Icon name="check" size={14} sw={3.2} color={C.ink} />}
        </span>
      </button>
    );
  };

  const take = async () => {
    if (!chosen) return;
    await replaceCurrent(it.key, chosen.id);
    go('training', true);
  };

  return (
    <div className="screen plain">
      <Img file={ex.image} focus={ex.focus} pos="center 20%" as="div" plain style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 260 }} />
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(14,26,20,.42)' }} onClick={() => go('training', true)} />

      <section
        aria-label="Übung ersetzen"
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: 'calc(118px + var(--off))', background: C.bg, borderRadius: '36px 36px 0 0', padding: '12px 20px var(--bottom)', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <span aria-hidden="true" className="grab" />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: C.text2 }}>
              Übung {idx + 1} · {name} besetzt?
              {partner && (
                <>
                  <br />
                  Supersatz mit {shortName(exById(plan, partner.exerciseId))}
                </>
              )}
            </span>
            <h1 style={{ margin: 0, fontSize: 26, lineHeight: 1.12, fontWeight: 700, letterSpacing: -0.8 }}>Was machst du stattdessen?</h1>
          </div>
          <button className="cb g a" aria-label="Schliessen" onClick={() => go('training', true)} style={{ flexShrink: 0 }}>
            <Icon name="close" size={18} sw={2.2} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0, flex: '0 1 auto' }}>
          <div className="hscroll" style={{ display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto', minHeight: 0, flex: '0 1 auto' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: C.text2, flexShrink: 0 }}>{q.trim() ? 'Suche im Katalog' : `Gleicher Muskel · ${ex.muscle || 'ohne Angabe'}`}</span>
            {same.map(row)}
            {!same.length && !q.trim() && (
              <span style={{ fontSize: 13, fontWeight: 500, color: C.text3, padding: '0 4px', flexShrink: 0 }}>Keine Alternative für diesen Muskel im Katalog.{similar.length ? '' : ' Such unten oder leg eine eigene Übung an.'}</span>
            )}
            {similar.length > 0 && (
              <span style={{ fontSize: 12, fontWeight: 700, color: C.text2, flexShrink: 0, marginTop: 6 }}>Ähnlich · {(RELATED[ex.muscle] ?? []).filter((m) => similar.some((e) => e.muscle === m)).join(', ')}</span>
            )}
            {similar.map(row)}
            {q.trim() && !exact && (
              <button className="row" onClick={() => void create()} style={{ background: 'rgba(255,255,255,.55)', border: '2px dashed rgba(14,26,20,.2)', flexShrink: 0 }}>
                <span style={{ width: 56, height: 56, borderRadius: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(14,26,20,.06)', flexShrink: 0 }}>
                  <Icon name="plus" size={20} />
                </span>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 15, fontWeight: 700 }}>«{q.trim()}» anlegen</span>
                  <span style={{ fontSize: 13, fontWeight: 500, color: C.text2 }}>Eigene Übung · {ex.muscle || 'ohne Muskel'}</span>
                </span>
              </button>
            )}
          </div>
          <label className="field" style={{ flexShrink: 0 }}>
            <Icon name="search" size={18} />
            <span className="sr">Andere Übung suchen</span>
            <input type="search" placeholder="Andere Übung suchen" value={q} onChange={(e) => setQ(e.target.value)} style={{ fontSize: 15 }} />
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, flexShrink: 0 }}>
          <button
            className="g a"
            onClick={() => void laterCurrent(it.key).then(() => go('training', true))}
            style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: 14, borderRadius: 22, textAlign: 'left' }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700 }}>
              <Icon name="down" size={18} />
              Später machen
            </span>
            <span style={{ fontSize: 12, fontWeight: 500, color: C.text2, lineHeight: 1.35 }}>Gerät besetzt? Kommt heute nochmals dran</span>
          </button>
          <button
            className="g a"
            onClick={() => void skipCurrent(it.key).then((fin) => go(fin ? 'abschluss' : 'training', true))}
            style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: 14, borderRadius: 22, textAlign: 'left' }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700 }}>
              <Icon name="skip" size={18} />
              Überspringen
            </span>
            <span style={{ fontSize: 12, fontWeight: 500, color: C.text2, lineHeight: 1.35 }}>Heute ohne {name}</span>
          </button>
        </div>

        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 10, flexShrink: 0 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: C.text3, textAlign: 'center' }}>{active.short ? 'Nur für diese Kurzversion.' : 'Beim Beenden fragen wir, ob der Wechsel in den Plan soll.'}</span>
          <button className="primary" disabled={!chosen} onClick={() => void take()}>
            <span className="ic">
              <Icon name="swap" size={16} sw={2.6} color={C.ink} />
            </span>
            {chosen ? `${shortName(chosen)} nehmen` : 'Übung wählen'}
          </button>
        </div>
      </section>
    </div>
  );
}

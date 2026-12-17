import { useLayoutEffect, useRef, useMemo, useState } from 'react';
import { getToken } from '../data/backup';
import { useGym } from '../state/useGym';
import { updateSettings } from '../state/store';
import { go } from '../state/router';
import { MUSCLE_IMAGES } from '../lib/catalog';
import { Img } from '../components/Img';
import { Icon } from '../components/Icon';
import { chapters, milestones } from '../lib/story';
import { muscleBalance } from '../lib/program';
import { exById, workoutLook } from '../lib/planUtil';
import { setCount, sortSessionsDesc } from '../lib/sessions';
import { recommendFor } from '../lib/progression';
import { addDays, localDate, fmtDateShort, fmtKg, shortName } from '../lib/format';

export function Gallery() {
  const { basePlan, sessions, settings } = useGym();
  const rewards = useMemo(() => milestones(basePlan, sessions), [basePlan, sessions]);
  return (
    <section className="journey">
      <div className="between">
        <h2>Titelbilder</h2>
        <b>
          {rewards.filter((r) => r.value >= r.target).length} / {rewards.length}
        </b>
      </div>
      <p>Wähle ein freigeschaltetes Bild für deinen Startbildschirm. Ohne Auswahl wechselt das Motiv bei jedem Besuch.</p>
      {!getToken() && <p>Die Motive liegen im privaten Bilderordner. Verbinde dein Backup in den Einstellungen, um fehlende Bilder zu laden.</p>}
      {rewards.map((r) => {
        const unlocked = r.value >= r.target;
        const selected = settings.wallpaper === r.file;
        return (
          <div className="reward g" key={r.file}>
            {unlocked ? (
              <Img file={r.file} as="div" className="reward-image" />
            ) : (
              <div className="locked">
                <Icon name="key" size={22} />
                Noch gesperrt
              </div>
            )}
            <div className="reward-info">
              <div className="between">
                <b>{r.title}</b>
                {unlocked && <Icon name="check" />}
              </div>
              <small>
                {Math.min(r.value, r.target)} / {r.target} {r.unit}
              </small>
              {unlocked ? (
                <button className="btn2" aria-pressed={selected} onClick={() => void updateSettings({ wallpaper: selected ? null : r.file })}>
                  {selected ? 'Aktiv · wieder wechseln' : 'Als Titelbild wählen'}
                </button>
              ) : (
                <progress value={r.value} max={r.target} aria-label={r.unit} />
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}

export function Journey() {
  const { plan, sessions, history } = useGym();
  const [offset, setOffset] = useState(0);
  const cycles = useMemo(() => chapters(plan, sessions), [plan, sessions]);
  const index = Math.max(0, cycles.length - 1 - offset);
  const group = cycles[index];
  const last = sortSessionsDesc(sessions)
    .filter((s) => s.entries.some((e) => e.sets.length))
    .slice(0, Math.max(1, plan.cycle.length));
  const balance = muscleBalance(plan, group ?? last);
  const tip = plan.workouts
    .filter((w) => plan.cycle.includes(w.id))
    .flatMap((w) => w.items)
    .map((it) => {
      const ex = exById(plan, it.exerciseId);
      return { ex, rec: recommendFor(it, ex, history, { today: localDate() }) };
    })
    .find((x) => x.rec.trend === 'up');
  return (
    <section className="journey">
      {group ? (
        <>
          <div className="between">
            <button className="cb a g" aria-label="Älteres Kapitel" disabled={!index} onClick={() => setOffset(offset + 1)}>
              <Icon name="back" />
            </button>
            <div className="manga-title">Kapitel {String(index + 1).padStart(2, '0')}</div>
            <button className="cb a g" aria-label="Neueres Kapitel" disabled={!offset} onClick={() => setOffset(offset - 1)}>
              <Icon name="chevron" />
            </button>
          </div>
          <div className="manga">
            {group.map((s, i) => {
              const w = plan.workouts.find((w) => w.id === s.workoutId);
              const entry = s.entries.filter((e) => e.sets.length).sort((a, b) => Number(b.sets.length) - Number(a.sets.length))[0];
              const ex = exById(plan, entry.exerciseId);
              const art = i === 0 ? workoutLook(plan, s.workoutId) : ex;
              return (
                <button key={s.id} className="a" onClick={() => go('verlauf/' + s.id)} aria-label={`${w?.name} · ${fmtDateShort(s.date)}`}>
                  <Img file={art.image} focus={art.focus} pos="center 20%" />
                  <strong>{(w?.name ?? '').replace('Ganzkörper ', '')}</strong>
                  <span>{i === 0 ? setCount(s) + ' Sätze' : shortName(ex) + ' · ' + entry.sets.map((x) => x.reps).join(' + ')}</span>
                </button>
              );
            })}
          </div>
          <div className="chapter-caption">
            <b>
              {group.length} Einheiten · {group.reduce((n, s) => n + setCount(s), 0)} Sätze
              {group.every((s) => s.durationSec) && ` · ${Math.round(group.reduce((n, s) => n + s.durationSec!, 0) / 60)} Min`}
            </b>
            <small>
              {fmtDateShort(group[0].date)} – {fmtDateShort(group[group.length - 1].date)}
            </small>
          </div>
          {tip && !offset && (
            <div className="next-chapter">
              <small>Im nächsten Kapitel</small>
              <b>
                {fmtKg(tip.rec.kg!)} kg · {shortName(tip.ex)}
              </b>
            </div>
          )}
        </>
      ) : (
        <p>Nach dem ersten vollständigen Durchlauf deiner Zykluseinheiten erscheint hier dein erstes Kapitel.</p>
      )}
      <h2>Direkte Sätze</h2>
      <p>
        {group ? 'Dieses Kapitel' : 'Letzte ' + last.length + ' Einheiten'} im Vergleich zu einem ganzen Zyklus deines aktuellen Plans. Auch ein verkürztes
        Training zählt für den Zyklus.
      </p>
      <div className="g muscles">
        {balance.map((row) => {
          const image = MUSCLE_IMAGES.get(row.muscle) ?? plan.exercises.find((e) => e.muscle === row.muscle && e.image)?.image;
          return (
            <div className="between" key={row.muscle}>
              <div className="ring" style={{ background: `conic-gradient(#7db32a ${Math.min(100, (row.done / row.target) * 100)}%, #dce4dc 0)` }}>
                <Img file={image} pos="center 20%" />
              </div>
              <b>{row.muscle}</b>
              <span>
                {row.done} / {row.target}
              </span>
            </div>
          );
        })}
      </div>
      <Calendar />
    </section>
  );
}

export function Calendar() {
  const { sessions } = useGym();
  const end = localDate();
  const heat = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (heat.current) heat.current.scrollLeft = heat.current.scrollWidth;
  }, [end]);
  const days = new Map<string, number>();
  for (const s of sessions) days.set(s.date, (days.get(s.date) ?? 0) + setCount(s));
  const [date, setDate] = useState('');
  const shown = Array.from({ length: 364 }, (_, i) => addDays(end, i - 363));
  return (
    <div className="calendar">
      <div className="between">
        <h2>Trainingsjahr</h2>
        <b>{shown.filter((d) => days.get(d)).length} Tage</b>
      </div>
      <p>52 Wochen bis heute · je dunkler, desto mehr Sätze</p>
      <div ref={heat} className="heat hscroll">
        {shown.map((d) => {
          const n = days.get(d) ?? 0;
          return (
            <button
              className="a"
              key={d}
              disabled={!n}
              onClick={() => setDate(d)}
              aria-label={`${d} · ${n} Sätze`}
              style={{ background: n > 12 ? '#194c36' : n > 7 ? '#42905a' : n ? '#9ccc49' : '#c6d2c7' }}
            />
          );
        })}
      </div>
      {date && (
        <button className="btn2" onClick={() => go('verlauf/' + sessions.find((s) => s.date === date)!.id)}>
          {fmtDateShort(date)} · {days.get(date)} Sätze <Icon name="chevron" />
        </button>
      )}
    </div>
  );
}

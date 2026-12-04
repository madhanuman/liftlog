import { useMemo, useState } from 'react';
import { BackupChip, Nav, Sheet, SheetHead, useConfirm, useNow } from '../components/ui';
import { Icon, PlayIcon } from '../components/Icon';
import { Img } from '../components/Img';
import { useGreetingImage } from '../data/greetings';
import { go } from '../state/router';
import { discardWorkout, endDeload, skipOptionalInCycle, snoozeDeload, startDeload, startWorkout, useApp } from '../state/store';
import { nextWorkoutId, plannedCount, doneEntries, sessionsThisWeek, sortSessionsDesc } from '../lib/sessions';
import { estimateMinutes, exById, workoutLook, workoutSummary } from '../lib/planUtil';
import { fmtClock, fmtDateRel, fmtDateShort, localDate, shortName } from '../lib/format';
import { daysSinceTraining, STALL_SESSIONS } from '../lib/progression';
import { deloadActive, deloadAdvice, type DeloadAdvice } from '../lib/deload';
import { currentIndex } from '../lib/active';
import { unlockAudio } from '../lib/sound';
import type { Plan, Workout } from '../types';
import { C, TONE } from '../theme';

function adviceText(a: DeloadAdvice, plan: Plan): string {
  const tail = 'Eine Woche mit halben Sätzen bei gleichem Gewicht';
  if (a.reason === 'weeks') return `Seit ${a.weeks} Wochen trainierst du ohne Pause. ${tail} gibt Muskeln und Gelenken Zeit, sich zu erholen.`;
  const names = a.exerciseIds.map((id) => shortName(exById(plan, id)));
  const who = names.length > 3 ? `${names.slice(0, 2).join(', ')} und ${names.length - 2} weitere Übungen` : `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}`;
  return `${who} stehen seit ${STALL_SESSIONS} Einheiten still. ${tail} bringt meist wieder Schwung.`;
}

export function Home() {
  const app = useApp();
  const greet = useGreetingImage();
  const { plan, sessions, settings, active } = app;
  const now = useNow(active ? 1000 : 60_000);
  const nextId = nextWorkoutId(plan, sessions, settings.cycleSkipAfter);
  const [picked, setPicked] = useState<string | null>(null);
  const [freeOpen, setFreeOpen] = useState(false);
  const [confirmNode, ask] = useConfirm();

  const heroId = active ? active.workoutId : picked ?? nextId;
  const hero = plan.workouts.find((w) => w.id === heroId) ?? plan.workouts[0];
  const today = localDate(new Date(now));
  const summary = useMemo(() => (hero ? workoutSummary(plan, hero, sessions, today) : null), [plan, hero, sessions, today]);
  const gap = daysSinceTraining(sessions, today);
  const deloadOn = deloadActive(settings, today);
  const lightHero = active ? !!active.deload : deloadOn;
  const training = !!active;
  const advice = useMemo(() => (training ? null : deloadAdvice(plan, sessions, settings, today)), [training, plan, sessions, settings, today]);
  const cycle = plan.cycle.map((id) => plan.workouts.find((w) => w.id === id)).filter((w): w is Workout => !!w);
  const last = sortSessionsDesc(sessions)[0];
  const lastWorkout = last && plan.workouts.find((w) => w.id === last.workoutId);
  const lastLook = last ? workoutLook(plan, last.workoutId) : null;
  const nextWorkout = plan.workouts.find((w) => w.id === nextId);
  const afterSkip = nextWorkout?.optionalInCycle ? cycle[(cycle.findIndex((w) => w.id === nextId) + 1) % cycle.length] : null;

  const start = async () => {
    unlockAudio();
    if (active) {
      go(active.rest ? 'pause' : 'training');
      return;
    }
    if (!hero) return;
    await startWorkout(hero.id);
    go('training');
  };

  const pick = async (id: string) => {
    if (active && id !== active.workoutId) {
      const w = plan.workouts.find((x) => x.id === id);
      const ok = await ask({ title: 'Training läuft noch', text: `${active.workoutName} verwerfen und ${w?.name ?? ''} wählen? Bereits geloggte Sätze gehen verloren.`, ok: 'Verwerfen', danger: true });
      if (!ok) return;
      await discardWorkout();
    }
    setPicked(id === nextId ? null : id);
  };

  const stopDeload = async () => {
    const ok = await ask({ title: 'Leichte Woche beenden?', text: 'Ab der nächsten Einheit gelten wieder die vollen Sätze.', ok: 'Beenden' });
    if (ok) await endDeload();
  };

  const heroLabel = active ? 'Läuft gerade' : hero?.id === nextId ? 'Nächste Einheit im Zyklus' : 'Gewählte Einheit';
  const heroMeta = active
    ? `Übung ${Math.max(1, currentIndex(active) + 1)} von ${active.items.length} · ${fmtClock((now - active.startedAt) / 1000)}`
    : hero
      ? `${hero.items.length} Übungen · ca. ${estimateMinutes(hero, settings.defaultRestSec, lightHero)} Min`
      : '';

  const week = sessionsThisWeek(sessions, new Date(now));
  const lastDone = last ? doneEntries(last).length : 0;
  const lastTotal = last ? plannedCount(last, plan) : 0;
  const pct = lastTotal ? Math.min(100, Math.round((lastDone / lastTotal) * 100)) : 0;

  return (
    <div className="screen grad">
      <div className="scroll">
        <div style={greet ? { position: 'relative', margin: 'calc(-1 * var(--top)) -20px 0', padding: 'var(--top) 20px 0', height: 214, boxSizing: 'content-box' } : undefined}>
          {greet && (
            <Img
              file={greet}
              pos="center 28%"
              as="div"
              plain
              style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 'calc(var(--top) + 250px)', WebkitMaskImage: 'linear-gradient(180deg, #000 0%, #000 58%, transparent 96%)', maskImage: 'linear-gradient(180deg, #000 0%, #000 58%, transparent 96%)' }}
            />
          )}
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="g" style={{ width: 44, height: 44, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 16 }}>
              {(settings.userName || 'S').slice(0, 1).toUpperCase()}
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <BackupChip />
            </div>
          </div>
        </div>

        <h1 style={{ position: 'relative', margin: '20px 0 20px', fontSize: 30, lineHeight: 1.12, fontWeight: 600, letterSpacing: -1 }}>
          Hey {settings.userName}
          <br />
          <span style={{ color: C.text3 }}>{active ? `${active.workoutName} läuft noch` : hero ? (hero.id === nextId ? `heute ist ${hero.name} dran` : `heute machst du ${hero.name}`) : 'leg einen Plan an'}</span>
        </h1>

        {hero && (
          <Img file={hero.image} focus={hero.focus} pos="center 35%" as="div" style={{ position: 'relative', height: 268, borderRadius: 32, overflow: 'hidden' }}>
            <div className="g" style={{ position: 'absolute', left: 10, right: 10, bottom: 10, borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: C.text2 }}>{heroLabel}</span>
                  <span style={{ fontSize: 26, fontWeight: 700, letterSpacing: -0.8 }}>{hero.name}</span>
                  <span style={{ fontSize: 13, fontWeight: 500, color: C.text2 }}>{heroMeta}</span>
                </div>
                <button
                  className="a"
                  aria-label={active ? 'Training fortsetzen' : 'Training starten'}
                  onClick={() => void start()}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, height: 52, padding: '0 20px 0 16px', borderRadius: 999, background: C.ink, color: C.white, fontSize: 15, fontWeight: 600, flexShrink: 0 }}
                >
                  <PlayIcon size={18} color={C.lime} />
                  {active ? 'Weiter' : 'Start'}
                </button>
              </div>
              {lightHero ? (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className="chip" style={TONE.hold}>Leichte Woche · halbe Sätze</span>
                </div>
              ) : summary && summary.comeback > 0 ? (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className="chip" style={TONE.hold}>Wiedereinstieg nach {gap} Tagen · rund 10 % leichter</span>
                </div>
              ) : (
                summary && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {summary.up > 0 && <span className="chip" style={TONE.up}>↑ {summary.up} steigern</span>}
                    {summary.down > 0 && <span className="chip" style={TONE.down}>↓ {summary.down} reduzieren</span>}
                    {summary.hold > 0 && <span className="chip" style={TONE.hold}>{summary.hold} halten</span>}
                    {summary.fresh > 0 && <span className="chip" style={TONE.hold}>{summary.fresh} neu</span>}
                  </div>
                )
              )}
            </div>
          </Img>
        )}

        {!active && deloadOn && settings.deloadUntil && (
          <div className="g" style={{ marginTop: 12, borderRadius: 24, padding: '12px 12px 12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1, minWidth: 0 }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>Leichte Woche</span>
              <span style={{ fontSize: 13, fontWeight: 500, color: C.text2, lineHeight: 1.35 }}>Bis {fmtDateShort(settings.deloadUntil)}: halbe Sätze, gleiches Gewicht, nicht bis ans Limit.</span>
            </div>
            <button className="btn2" onClick={() => void stopDeload()} style={{ background: C.neutralBg, color: C.ink, flexShrink: 0 }}>
              Beenden
            </button>
          </div>
        )}

        {!active && !deloadOn && advice && (
          <div className="g" style={{ marginTop: 12, borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>Zeit für eine leichte Woche</span>
              <span style={{ fontSize: 13, fontWeight: 500, color: C.text2, lineHeight: 1.4 }}>{adviceText(advice, plan)}</span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn2" onClick={() => void startDeload()} style={{ flexGrow: 1, justifyContent: 'center', background: C.ink, color: C.white }}>
                Leichte Woche starten
              </button>
              <button className="btn2" onClick={() => void snoozeDeload()} style={{ justifyContent: 'center', background: C.neutralBg, color: C.ink }}>
                Später
              </button>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', margin: '24px 0 12px' }}>
          <span style={{ fontSize: 16, fontWeight: 700 }}>Zyklus</span>
          {!active && afterSkip && nextWorkout ? (
            // bewusst dezent: die Einheit ist optional, soll aber nicht zum Auslassen einladen
            <button
              className="a hit"
              aria-label={`${nextWorkout.name} auslassen, weiter mit ${afterSkip.name}`}
              onClick={() => void skipOptionalInCycle().then(() => setPicked(null))}
              style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 600, color: C.text3, padding: '4px 0' }}
            >
              <Icon name="skip" size={14} />
              {nextWorkout.name} auslassen
            </button>
          ) : (
            <span style={{ fontSize: 13, fontWeight: 600, color: C.text2 }}>Einheit wählen</span>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          {cycle.map((w) => {
            const sel = w.id === hero?.id;
            return (
              <button key={w.id} className="a" onClick={() => void pick(w.id)} aria-pressed={sel} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, color: sel ? C.ink : C.ink2 }}>
                {sel ? (
                  <span style={{ width: 62, height: 62, borderRadius: 999, padding: 3, boxSizing: 'border-box', border: `3px solid ${C.ink}`, display: 'block' }}>
                    <Img file={w.image} focus={w.focus} style={{ width: '100%', height: '100%', borderRadius: 999 }} />
                  </span>
                ) : w.optionalInCycle ? (
                  <span style={{ width: 62, height: 62, borderRadius: 999, padding: 3, boxSizing: 'border-box', border: `2px dashed ${C.text4}`, display: 'block' }}>
                    <Img file={w.image} focus={w.focus} style={{ width: '100%', height: '100%', borderRadius: 999, opacity: 0.7 }} />
                  </span>
                ) : (
                  <Img file={w.image} focus={w.focus} style={{ width: 62, height: 62, borderRadius: 999 }} />
                )}
                <span style={{ fontSize: 12, fontWeight: sel ? 700 : 600 }}>{w.name}</span>
              </button>
            );
          })}
          <button className="a" onClick={() => setFreeOpen(true)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, color: C.ink2 }}>
            <span className="g" style={{ width: 62, height: 62, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' }}>
              <Icon name="plus" size={22} />
            </span>
            <span style={{ fontSize: 12, fontWeight: 600 }}>Frei</span>
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', margin: '24px 0 12px' }}>
          <span style={{ fontSize: 16, fontWeight: 700 }}>Zuletzt</span>
          <span style={{ fontSize: 13, fontWeight: 600, color: C.text2 }}>
            {week} {week === 1 ? 'Einheit' : 'Einheiten'} diese Woche
          </span>
        </div>
        {last ? (
          <button className="g a" onClick={() => go(`verlauf/${last.id}`)} style={{ width: '100%', borderRadius: 24, padding: '10px 14px 10px 10px', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left' }}>
            <Img file={lastLook?.image} focus={lastLook?.focus} style={{ width: 56, height: 56, borderRadius: 18, flexShrink: 0 }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1 }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>{lastWorkout?.name ?? last.workoutName}</span>
              <span style={{ fontSize: 13, fontWeight: 500, color: C.text2 }}>
                {fmtDateRel(last.date)} · {lastDone} von {lastTotal} Übungen
              </span>
            </div>
            <svg width="40" height="40" viewBox="0 0 40 40" role="img" aria-label={`${pct} Prozent erledigt`} style={{ flexShrink: 0 }}>
              <circle cx="20" cy="20" r="16" fill="none" stroke="rgba(14,26,20,.1)" strokeWidth="4" />
              <circle cx="20" cy="20" r="16" fill="none" stroke={C.ink} strokeWidth="4" strokeLinecap="round" pathLength={100} strokeDasharray={`${pct} 100`} transform="rotate(-90 20 20)" />
              <text x="20" y="24" textAnchor="middle" fontSize={pct === 100 ? 9 : 10} fontWeight="700" fill={C.ink} fontFamily="Plus Jakarta Sans, sans-serif">
                {pct}%
              </text>
            </svg>
          </button>
        ) : (
          <div className="g" style={{ borderRadius: 24, padding: '18px 16px', fontSize: 14, fontWeight: 500, color: C.text2 }}>Noch keine Einheit geloggt. Tipp auf Start.</div>
        )}
      </div>

      <Nav active="home" />

      {freeOpen && (
        <Sheet label="Einheit wählen" onClose={() => setFreeOpen(false)}>
          <SheetHead kicker="Frei wählen" title="Welche Einheit?" onClose={() => setFreeOpen(false)} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto' }}>
            {plan.workouts.map((w) => (
              <button
                key={w.id}
                className="row a"
                onClick={() => {
                  setFreeOpen(false);
                  void pick(w.id);
                }}
                style={w.id === hero?.id ? { background: C.white, border: `2px solid ${C.ink}` } : { background: 'rgba(255,255,255,.55)', border: '2px solid transparent' }}
              >
                <Img file={w.image} focus={w.focus} style={{ width: 56, height: 56, borderRadius: 18, flexShrink: 0 }} />
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 15, fontWeight: 700 }}>{w.name}</span>
                  <span style={{ fontSize: 13, fontWeight: 500, color: C.text2 }}>
                    {w.items.length} Übungen · ca. {estimateMinutes(w, settings.defaultRestSec)} Min{w.id === nextId ? ' · im Zyklus dran' : ''}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {confirmNode}
    </div>
  );
}

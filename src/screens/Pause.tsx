import { useEffect } from 'react';
import { SetFeedback } from '../components/SetFeedback';
import { useNow } from '../components/ui';
import { Icon, PauseIcon, PlayIcon } from '../components/Icon';
import { Superset } from '../components/Superset';
import { Img } from '../components/Img';
import { go } from '../state/router';
import { restAdjust, restEnd, restToggle, updateSettings, useApp } from '../state/store';
import { currentIndex, currentItem, currentPair, restLeftMs, shortLeft } from '../lib/active';
import { exById } from '../lib/planUtil';
import { fmtClock, fmtKg, fmtRest, fmtTime, fmtTimer, shortName } from '../lib/format';
import { unlockAudio } from '../lib/sound';
import { C } from '../theme';

export function Pause() {
  const { active, plan, settings } = useApp();
  const now = useNow(250);

  useEffect(() => {
    if (!active?.rest) go('training', true);
  }, [active?.rest]);

  if (!active?.rest) return <div className="screen plain" />;
  const it = currentItem(active);
  const idx = currentIndex(active);
  const pair = currentPair(active);
  const moment = active.moment;
  const left = Math.min(shortLeft(active, now), restLeftMs(active.rest, now)) / 1000;
  const paused = active.rest.pausedLeftMs != null;
  const progress = Math.min(100, Math.max(0, (1 - left / active.rest.durationSec) * 100));
  const ex = it ? exById(plan, it.exerciseId) : null;

  // nächste Übung + bis zu 3 folgende offene
  const upcoming = active.items.filter((x, i) => x.key !== it?.key && i > idx && x.status === 'todo' && x.logged.length < x.sets).slice(0, 3);
  const thumbs = [it, ...upcoming].filter(Boolean) as NonNullable<typeof it>[];
  const setNo = it ? it.logged.length + 1 : 1;
  const target = it ? it.targets[it.logged.length] ?? it.targets[it.targets.length - 1] : null;
  const kg = it && it.logged.length ? it.logged[it.logged.length - 1].kg : target?.kg ?? null;
  const sameAsBefore = it ? it.logged.length > 0 : false;

  return (
    <div className="screen plain rest-screen">
      <Img file={moment?.file ?? ex?.image} focus={moment ? null : ex?.focus} pos={moment ? 'center 30%' : 'center 8%'} as="div" className="rest-art">
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: '32%',
            background: `linear-gradient(180deg, rgba(244,241,231,0) 0%, ${C.bg} 100%)`,
          }}
        />
        {moment && (
          <span className="moment-label" role="status">
            {moment.pair ? 'Supersatz' : shortName(exById(plan, moment.exerciseId))} geschafft
          </span>
        )}
      </Img>

      <div className="rest-header between">
        <button className="cb g a" aria-label="Zurück zum Training" onClick={() => go('training', true)}>
          <Icon name="back" />
        </button>
        <SetFeedback undo={active.undo}>
          <span className="chip g" style={{ height: 44, boxSizing: 'border-box', padding: '0 16px', fontSize: 14 }}>
            {active.short ? 'Verkürzt' : active.workoutName} · {fmtClock((now - active.startedAt) / 1000)}
          </span>
        </SetFeedback>
        <button
          className="cb g a"
          aria-label={settings.sound ? 'Ton aus' : 'Ton an'}
          aria-pressed={settings.sound}
          onClick={() => {
            unlockAudio();
            void updateSettings({ sound: !settings.sound });
          }}
        >
          <Icon name={settings.sound ? 'volume' : 'mute'} />
        </button>
      </div>

      <div className="rest-next">
        {pair ? (
          <Superset active={active} plan={plan} pause />
        ) : (
          [0, 1, 2, 3].map((i) => {
            const t = thumbs[i];
            if (!t) return <div key={i} style={{ width: 72 }} />;
            const e = exById(plan, t.exerciseId);
            return i === 0 ? (
              <div key={t.key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, width: 72 }}>
                <span
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 999,
                    padding: 3,
                    boxSizing: 'border-box',
                    border: `3px solid ${C.ink}`,
                    background: C.bg,
                    display: 'block',
                  }}
                >
                  <Img file={e.image} focus={e.focus} style={{ width: '100%', height: '100%', borderRadius: 999 }} />
                </span>
                <span style={{ fontSize: 12, fontWeight: 700, textAlign: 'center', lineHeight: 1.25, height: 30 }}>{shortName(e)}</span>
              </div>
            ) : (
              <div key={t.key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, width: 72 }}>
                <Img file={e.image} focus={e.focus} style={{ width: 52, height: 52, borderRadius: 999, border: `3px solid ${C.bg}` }} />
                <span style={{ fontSize: 12, fontWeight: 600, color: C.ink2, textAlign: 'center', lineHeight: 1.25, height: 30 }}>{shortName(e)}</span>
              </div>
            );
          })
        )}
      </div>

      <div className="rest-count">
        <span style={{ fontSize: 13, fontWeight: 600, color: C.text2 }}>
          {(sameAsBefore && !pair) || !ex ? `Pause · als Nächstes Satz ${setNo} von ${it?.sets ?? 1}` : `Pause · als Nächstes ${shortName(ex)}`}
        </span>
        <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: -0.4 }}>
          {target ? (kg ? `${fmtKg(kg)} kg × ${target.reps}` : `${target.reps} Wdh.`) : ''}
        </span>
        <span
          className="dot"
          style={{ fontSize: 'clamp(72px, 12dvh, 104px)', marginTop: 2, letterSpacing: 0 }}
          role="timer"
          aria-label={`Noch ${Math.floor(left / 60)} Minuten ${Math.ceil(left % 60)} Sekunden`}
        >
          {fmtTimer(left)}
        </span>
        <div style={{ width: 220, height: 6, borderRadius: 99, background: 'rgba(14,26,20,.1)', marginTop: 10, overflow: 'hidden' }}>
          <div style={{ width: `${progress}%`, height: '100%', borderRadius: 99, background: C.ink, transition: 'width .25s linear' }} />
        </div>
        <span style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>{paused ? 'angehalten' : `weiter um ${fmtTime(active.rest.endsAt)}`}</span>
        <span style={{ fontSize: 12, fontWeight: 500, color: C.text3 }}>von {fmtRest(active.rest.durationSec)}{active.short && ` · noch ${fmtTimer(shortLeft(active,now)/1000)} bis zum Limit`}</span>
      </div>

      <div className="rest-buttons">
        <button
          className="cb g a"
          aria-label="15 Sekunden weniger"
          onClick={() => void restAdjust(-15)}
          style={{ width: 56, height: 56, fontSize: 14, fontWeight: 700 }}
        >
          −15
        </button>
        <button
          className="a"
          aria-label={paused ? 'Pause fortsetzen' : 'Pause anhalten'}
          onClick={() => void restToggle()}
          style={{ width: 132, height: 64, borderRadius: 999, background: C.ink, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 10px 30px rgba(14,26,20,.18)' }}
        >
          {paused ? <PlayIcon size={24} color={C.lime} /> : <PauseIcon />}
        </button>
        <button className="cb g a" aria-label="15 Sekunden mehr" onClick={() => void restAdjust(15)} style={{ width: 56, height: 56, fontSize: 14, fontWeight: 700 }}>
          +15
        </button>
        <button
          className="cb g a"
          aria-label="Pause überspringen"
          onClick={() => {
            void restEnd();
            go('training', true);
          }}
          style={{ width: 56, height: 56 }}
        >
          <Icon name="skip" />
        </button>
      </div>
    </div>
  );
}

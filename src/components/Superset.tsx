import { createPortal } from 'react-dom';
import { useConfirm } from './ui';
import { go } from '../state/router';
import { splitCurrentPair } from '../state/store';
import { currentPair, currentItem, splitSuperset, type ActiveSession } from '../lib/active';
import { repRange, shortName } from '../lib/format';
import { exById } from '../lib/planUtil';
import type { Plan, Exercise } from '../types';
import { Img } from './Img';

interface Props {
  active: ActiveSession;
  plan: Plan;
  onZoom?: (exercise: Exercise) => void;
  pause?: boolean;
}

/** Gleiche Reihenfolge in beiden Hälften einer Runde, auch nach dem Neuladen. */
export function Superset({ active, plan, pause, onZoom }: Props) {
  const [confirm, ask] = useConfirm();
  const pair = currentPair(active);
  if (!pair) return null;
  const split = async () => {
    const next = currentItem(splitSuperset(active));
    if (!next || !active.current) return;
    const ok = await ask({
      title: 'Supersatz trennen?',
      text: `Deine Sätze bleiben gespeichert. Weiter geht’s mit ${shortName(exById(plan, next.exerciseId))}. Der Plan bleibt gleich.`,
      ok: 'Nur heute trennen',
    });
    if (!ok) return;
    const resting = await splitCurrentPair(active.current);
    if (resting && !pause) go('pause');
  };
  return (
    <>
      <section className="pair" aria-label="Supersatz" aria-live="polite">
        <div className="pair-caption">
          <b>
            Supersatz · Runde {pair.round} von {pair.rounds}
          </b>
          {onZoom || pause ? (
            <button className="a split-pair" onClick={() => void split()}>
              Trennen
            </button>
          ) : (
            <span>{pair.second ? '2. Übung' : '1. Übung'}</span>
          )}
        </div>
        <div className="pair-line">
          {pair.members.map((member, i) => {
            const ex = exById(plan, member.exerciseId);
            const focused = member.key === active.current;
            const done = pair.second && i === 0;
            const inner = (
              <>
                <Img file={ex.image} focus={ex.focus} pos={onZoom ? 'center 6%' : 'center 20%'} />
                <span>
                  <strong>{shortName(ex)}</strong>
                  <small>
                    {done ? '✓ Erledigt' : focused ? (pause ? 'Als Nächstes' : 'Jetzt') : 'Danach'} · {repRange(member)}
                  </small>
                </span>
              </>
            );
            const cls = 'pair-member' + (focused ? ' selected' : '');
            return onZoom ? (
              <button
                key={member.key}
                className={'a ' + cls}
                aria-current={focused ? 'step' : undefined}
                aria-label={ex.name + ' · Bild vergrössern'}
                onClick={() => onZoom(ex)}
              >
                {inner}
              </button>
            ) : (
              <div key={member.key} className={cls} aria-current={focused ? 'step' : undefined}>
                {inner}
              </div>
            );
          })}
        </div>
      </section>
      {confirm && createPortal(confirm, document.body)}
    </>
  );
}

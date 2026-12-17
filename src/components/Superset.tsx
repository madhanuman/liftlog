import { currentPair, type ActiveSession } from '../lib/active';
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
  const pair = currentPair(active);
  if (!pair) return null;
  return (
    <section className="pair" aria-label="Supersatz" aria-live="polite">
      <div className="pair-caption">
        <b>
          Supersatz · Runde {pair.round} von {pair.rounds}
        </b>
        <span>{pause ? 'Nach der Pause' : pair.second ? '2. Übung' : '1. Übung'}</span>
      </div>
      <div className="pair-line">
        {pair.members.map((member, i) => {
          const ex = exById(plan, member.exerciseId);
          const focused = member.key === active.current;
          const done = pair.second && i === 0;
          const inner = (
            <>
              <Img file={ex.image} focus={ex.focus} pos="center 20%" />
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
  );
}

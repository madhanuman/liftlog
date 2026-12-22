import { useMemo, useState } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Icon } from '../components/Icon';
import { Superset } from '../components/Superset';
import { Img } from '../components/Img';
import { Redirect, useNow } from '../components/ui';
import { go } from '../state/router';
import { getState, laterCurrent, reorderActive, restoreSkipped, useApp } from '../state/store';
import { canDefer, currentPair, openBlocks, isFixed, isSkipped, type ActiveItem } from '../lib/active';
import { isLeg } from '../lib/program';
import { exById } from '../lib/planUtil';
import { baseName, fmtClock, fmtKg, repRange } from '../lib/format';
import type { Plan } from '../types';
import { C } from '../theme';

function SortRow({ it, partner, n, on, plan, onPick }: { it: ActiveItem; partner?: ActiveItem; n: number; on: boolean; plan: Plan; onPick: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: it.key });
  const ex = exById(plan, it.exerciseId);
  const kg = it.targets[0]?.kg;
  const second = partner ? exById(plan, partner.exerciseId) : null;
  const label = second ? `${baseName(ex)} + ${baseName(second)}` : baseName(ex);
  return (
    <div
      ref={setNodeRef}
      className="row ro"
      role="button"
      tabIndex={0}
      aria-pressed={on}
      onClick={onPick}
      style={{
        cursor: 'pointer',
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 5 : undefined,
        position: 'relative',
        ...(on || isDragging
          ? { background: C.white, border: `2px solid ${C.ink}`, boxShadow: '0 12px 30px rgba(14,26,20,.12)' }
          : { background: 'rgba(255,255,255,.55)', border: '2px solid transparent' }),
      }}
    >
      <span className="dot" style={{ fontSize: 22, width: 22, textAlign: 'center', color: C.text4, flexShrink: 0 }}>
        {n}
      </span>
      <Img file={ex.image} focus={ex.focus} style={{ width: 48, height: 48, borderRadius: 999, flexShrink: 0 }} />
      <span style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1, minWidth: 0 }}>
        <span style={{ fontSize: 15, fontWeight: 700, overflowWrap: 'anywhere' }}>{label}</span>
        {partner ? (
          <span style={{ fontSize: 13, fontWeight: 700, color: C.text2 }}>
            Supersatz · {it.sets} + {partner.sets} Sätze
          </span>
        ) : (
          <span style={{ fontSize: 13, fontWeight: 500, color: C.text2 }}>
            {it.sets} × {repRange(it)}
            {kg ? ` · ${fmtKg(kg)} kg` : ''}
            {it.logged.length ? ` · ${it.logged.length} erledigt` : ''}
          </span>
        )}
      </span>
      <span
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`${label} verschieben`}
        onClick={(e) => e.stopPropagation()}
        style={{ touchAction: 'none', padding: 10, margin: -10, display: 'flex', cursor: 'grab' }}
      >
        <Icon name="grip" color={C.text4} />
      </span>
    </div>
  );
}

export function Order() {
  const { active, plan } = useApp();
  const now = useNow(1000);
  const fixed = useMemo(() => (active ? active.items.filter((x) => isFixed(active, x)) : []), [active]);
  const groups = useMemo(() => new Map((active ? openBlocks(active) : []).map((block) => [block[0].key, block])), [active]);
  const [order, setOrder] = useState<string[]>(() => [...groups.keys()]);
  const [sel, setSel] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  if (!active) return <Redirect to="" />;
  const pair = currentPair(active);
  const byKey = new Map(active.items.map((x) => [x.key, x]));
  const open = order.map((k) => byKey.get(k)).filter((x): x is ActiveItem => !!x);

  const leg = (key: string) => isLeg(plan.exercises.find(e=>e.id===byKey.get(key)?.exerciseId)?.muscle);
  const canMove = (d: number) => {
    if (!sel) return false;
    const other = order[order.indexOf(sel)+d];
    return !!other && leg(other)===leg(sel);
  };
  const move = (d: number) => {
    if (!sel || !canMove(d)) return;
    const i = order.indexOf(sel);
    const j = i + d;
    if (i < 0 || j < 0 || j >= order.length) return;
    setOrder(arrayMove(order, i, j));
  };

  const onDragEnd = (e: DragEndEvent) => {
    const { active: a, over } = e;
    setSel(String(a.id));
    if (!over || a.id === over.id || leg(String(a.id))!==leg(String(over.id))) return;
    setOrder((o) => arrayMove(o, o.indexOf(String(a.id)), o.indexOf(String(over.id))));
  };

  const save = () => reorderActive(order.flatMap((k) => groups.get(k)?.map((x) => x.key) ?? []));

  /** Zuerst die gewählte Reihenfolge sichern, dann verschieben und die Liste neu aufbauen. */
  const change = async (step: () => Promise<void>) => {
    await save();
    await step();
    const next = getState().active;
    setSel(null);
    if (next) setOrder(openBlocks(next).map((block) => block[0].key));
  };
  const rowButton = (label: string, aria: string, step: () => Promise<void>) => (
    <button className="chip a hit" aria-label={aria} onClick={() => void change(step)} style={{ background: C.ink, color: C.white, padding: '8px 14px', fontSize: 13, flexShrink: 0 }}>
      {label}
    </button>
  );
  const current = active.current;

  const apply = async () => {
    await save();
    go('training', true);
  };

  return (
    <div className="screen grad55">
      <div className="scroll" style={{ paddingBottom: 120 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <button className="cb g a" aria-label="Zurück zum Training" onClick={() => go('training', true)}>
            <Icon name="back" />
          </button>
          <span className="chip g" style={{ height: 44, boxSizing: 'border-box', padding: '0 16px', fontSize: 14 }}>
            {active.workoutName} · {fmtClock((now - active.startedAt) / 1000)}
          </span>
        </div>

        <h1 style={{ margin: '22px 0 6px', fontSize: 30, lineHeight: 1.12, fontWeight: 700, letterSpacing: -1 }}>Reihenfolge</h1>
        <p style={{ margin: '0 0 18px', fontSize: 14, fontWeight: 500, color: C.text2, lineHeight: 1.45 }}>
          Verschiebe eine Übung oder einen ganzen Supersatz. Gerät besetzt? «Später» stellt die laufende Übung hinten an. Beine bleiben am Schluss.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {fixed.map((it) => {
            if (pair?.members[0].key === it.key)
              return (
                <div key={it.key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
                  <div style={{ width: '100%' }}>
                    <Superset active={active} plan={plan} />
                  </div>
                  {current && canDefer(active) && rowButton('Supersatz später', 'Laufenden Supersatz später machen', () => laterCurrent(current))}
                </div>
              );
            if (pair?.members[1].key === it.key) return null;
            const ex = exById(plan, it.exerciseId);
            if (it.key === active.current) {
              return (
                <div key={it.key} className="row ro g" style={{ outline: `2px solid ${C.limeDark}`, outlineOffset: -2 }}>
                  <Img file={ex.image} focus={ex.focus} style={{ width: 52, height: 52, borderRadius: 999, flexShrink: 0 }} />
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1, minWidth: 0 }}>
                    <span style={{ fontSize: 15, fontWeight: 700 }}>{baseName(ex)}</span>
                    <span style={{ fontSize: 13, fontWeight: 500, color: C.text2 }}>
                      Satz {it.logged.length + 1} von {it.sets} · läuft
                    </span>
                  </span>
                  {canDefer(active) ? (
                    rowButton('Später', `${baseName(ex)} später machen`, () => laterCurrent(it.key))
                  ) : (
                    <span className="chip" style={{ background: C.lime, padding: '4px 10px', fontSize: 12 }}>
                      Jetzt
                    </span>
                  )}
                </div>
              );
            }
            const kg = it.logged.find((s) => s.kg)?.kg;
            return (
              <div key={it.key} className="row ro" style={{ background: 'rgba(14,26,20,.04)' }}>
                <Img file={ex.image} focus={ex.focus} style={{ width: 52, height: 52, borderRadius: 999, flexShrink: 0, opacity: 0.5 }} />
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1, minWidth: 0, color: C.text3 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, textDecoration: 'line-through' }}>{baseName(ex)}</span>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>
                    {it.status === 'skipped' ? 'übersprungen' : `${kg ? `${fmtKg(kg)} kg · ` : ''}${it.logged.map((s) => s.reps).join(' · ')}`}
                  </span>
                </span>
                {isSkipped(it) ? (
                  rowButton('Zurückholen', `${baseName(ex)} zurückholen`, () => restoreSkipped(it.key))
                ) : (
                  <span role="img" aria-label="Erledigt, fixiert" style={{ width: 28, height: 28, borderRadius: 999, background: C.ink, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon name="check" size={14} sw={3.2} color={C.lime} />
                  </span>
                )}
              </div>
            );
          })}

          {open.length > 0 && <span style={{ fontSize: 12, fontWeight: 700, color: C.text2, margin: '10px 0 2px' }}>Als Nächstes</span>}

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={order} strategy={verticalListSortingStrategy}>
              {open.map((it, i) => (
                <SortRow
                  key={it.key}
                  it={it}
                  partner={groups.get(it.key)?.[1]}
                  n={fixed.length - (pair ? 1 : 0) + i + 1}
                  on={sel === it.key}
                  plan={plan}
                  onPick={() => setSel(sel === it.key ? null : it.key)}
                />
              ))}
            </SortableContext>
          </DndContext>
        </div>
      </div>

      <div className="bottom" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div className="g" style={{ display: 'flex', gap: 4, padding: 6, borderRadius: 999, boxShadow: '0 8px 30px rgba(14,26,20,.08)' }}>
          <button className="cb" onClick={() => move(-1)} disabled={!canMove(-1)} aria-label="Ausgewählte Übung nach vorne" style={{ width: 52, height: 52, border: 0, background: 'rgba(14,26,20,.06)' }}>
            <Icon name="up" sw={2.2} />
          </button>
          <button className="cb" onClick={() => move(1)} disabled={!canMove(1)} aria-label="Ausgewählte Übung nach hinten" style={{ width: 52, height: 52, border: 0, background: 'rgba(14,26,20,.06)' }}>
            <Icon name="down" sw={2.2} />
          </button>
        </div>
        <button className="primary" onClick={() => void apply()} style={{ flexGrow: 1, width: 'auto' }}>
          <span className="ic">
            <Icon name="check" size={16} sw={3} color={C.ink} />
          </span>
          Übernehmen
        </button>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon, PlayIcon, type IconName } from './Icon';
import { go } from '../state/router';
import { getState, startWorkout, useApp } from '../state/store';
import { nextWorkoutId } from '../lib/sessions';
import { unlockAudio } from '../lib/sound';
import type { BackupStatus } from '../data/backup';

/* ---------- Navigation ---------- */

const TABS: { id: string; label: string; icon: IconName; path: string }[] = [
  { id: 'home', label: 'Home', icon: 'home', path: '' },
  { id: 'verlauf', label: 'Verlauf', icon: 'chart', path: 'verlauf' },
  { id: 'einstellungen', label: 'Einstellungen', icon: 'sliders', path: 'einstellungen' },
];

export async function playNext(): Promise<void> {
  unlockAudio();
  const s = getState();
  if (s.active) {
    go(s.active.rest ? 'pause' : 'training');
    return;
  }
  const id = nextWorkoutId(s.plan, s.sessions, s.settings.cycleSkipAfter);
  if (!id) return;
  await startWorkout(id);
  go('training');
}

export function Nav({ active }: { active: 'home' | 'verlauf' | 'einstellungen' }) {
  const { active: running } = useApp();
  return (
    <nav style={{ position: 'absolute', left: 20, right: 20, bottom: 'var(--bottom)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', zIndex: 10 }}>
      <div className="g" style={{ display: 'flex', alignItems: 'center', gap: 4, padding: 6, borderRadius: 999, boxShadow: '0 8px 30px rgba(14,26,20,.08)' }}>
        {TABS.map((t) =>
          t.id === active ? (
            <span key={t.id} aria-current="page" style={{ display: 'flex', alignItems: 'center', gap: 8, height: 44, padding: '0 18px 0 14px', borderRadius: 999, background: '#0E1A14', color: '#FFFFFF', fontSize: 14, fontWeight: 600 }}>
              <Icon name={t.icon} sw={1.8} />
              {t.label}
            </span>
          ) : (
            <button key={t.id} className="cb a" aria-label={t.label} style={{ width: 52 }} onClick={() => go(t.path, true)}>
              <Icon name={t.icon} sw={1.8} />
            </button>
          ),
        )}
      </div>
      <button
        className="a"
        aria-label={running ? 'Training fortsetzen' : 'Nächste Einheit starten'}
        onClick={() => void playNext()}
        style={{ width: 58, height: 58, borderRadius: 999, background: '#D6FF3D', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 30px rgba(14,26,20,.12)' }}
      >
        <PlayIcon />
      </button>
    </nav>
  );
}

/* ---------- Backup-Status ---------- */

export function backupLabel(b: BackupStatus): { text: string; color: string; icon: IconName } {
  switch (b.state) {
    case 'ok':
      return { text: 'Gesichert', color: '#2F6B4A', icon: 'cloudCheck' };
    case 'saving':
      return { text: 'Sichere …', color: '#56655C', icon: 'cloud' };
    case 'pending':
      return { text: b.pending === 1 ? 'Nicht gesichert (1 Änderung)' : `Nicht gesichert (${b.pending} Änderungen)`, color: '#56655C', icon: 'cloud' };
    case 'conflict':
      return { text: 'Backup-Konflikt', color: '#A33A0C', icon: 'alert' };
    case 'error':
      return { text: 'Backup-Fehler', color: '#A33A0C', icon: 'alert' };
    default:
      return { text: 'Kein Backup', color: '#A33A0C', icon: 'alert' };
  }
}

export function BackupChip() {
  const { backup } = useApp();
  const l = backupLabel(backup);
  return (
    <button className="chip g a" style={{ color: l.color }} onClick={() => go('einstellungen')}>
      <Icon name={l.icon} size={16} />
      {l.text}
    </button>
  );
}

/* ---------- Kleine Bausteine ---------- */

export function BackButton({ onClick, label = 'Zurück' }: { onClick: () => void; label?: string }) {
  return (
    <button className="cb g a" aria-label={label} onClick={onClick} style={{ border: '1px solid rgba(255,255,255,.9)' }}>
      <Icon name="back" />
    </button>
  );
}

export function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <button
      className="sw"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      style={on ? { background: '#0E1A14', justifyContent: 'flex-end' } : { background: 'rgba(14,26,20,.16)', justifyContent: 'flex-start' }}
    >
      <span className="knob" />
    </button>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 999, background: 'rgba(14,26,20,.06)' }}>
      {options.map((o) => (
        <button
          key={o.v}
          className="seg"
          aria-pressed={o.v === value}
          onClick={() => onChange(o.v)}
          style={o.v === value ? { background: '#0E1A14', color: '#FFFFFF' } : { background: 'transparent', color: '#3E4D45' }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PrimaryButton({ children, onClick, icon = 'check', disabled, style }: { children: ReactNode; onClick: () => void; icon?: IconName | null; disabled?: boolean; style?: CSSProperties }) {
  return (
    <button className="primary" onClick={onClick} disabled={disabled} style={style}>
      {icon && (
        <span className="ic">
          <Icon name={icon} size={16} sw={icon === 'check' ? 3 : 2.6} color="#0E1A14" />
        </span>
      )}
      {children}
    </button>
  );
}

export function Sheet({ children, onClose, label }: { children: ReactNode; onClose: () => void; label: string }) {
  return (
    <div className="overlay" onClick={onClose}>
      <section aria-label={label} className="sheet" onClick={(e) => e.stopPropagation()}>
        <span className="grab" aria-hidden="true" />
        {children}
      </section>
    </div>
  );
}

export function SheetHead({ kicker, title, onClose }: { kicker?: string; title: string; onClose: () => void }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {kicker && <span style={{ fontSize: 13, fontWeight: 600, color: '#56655C' }}>{kicker}</span>}
        <h1 style={{ margin: 0, fontSize: 26, lineHeight: 1.12, fontWeight: 700, letterSpacing: -0.8 }}>{title}</h1>
      </div>
      <button className="cb g a" aria-label="Schliessen" onClick={onClose} style={{ flexShrink: 0, border: '1px solid rgba(255,255,255,.9)' }}>
        <Icon name="close" size={18} sw={2.2} />
      </button>
    </div>
  );
}

export interface ConfirmOptions {
  title: string;
  text?: string;
  ok: string;
  cancel?: string;
  danger?: boolean;
}

export function Confirm({ opts, onDone }: { opts: ConfirmOptions; onDone: (ok: boolean) => void }) {
  return (
    <Sheet label={opts.title} onClose={() => onDone(false)}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h1 style={{ margin: 0, fontSize: 24, lineHeight: 1.15, fontWeight: 700, letterSpacing: -0.6 }}>{opts.title}</h1>
        {opts.text && <p style={{ margin: 0, fontSize: 14, fontWeight: 500, color: '#56655C', lineHeight: 1.45 }}>{opts.text}</p>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button className="primary" onClick={() => onDone(true)} style={opts.danger ? { background: '#A33A0C' } : undefined}>
          {opts.ok}
        </button>
        <button className="btn2 g" onClick={() => onDone(false)} style={{ justifyContent: 'center', height: 52 }}>
          {opts.cancel ?? 'Abbrechen'}
        </button>
      </div>
    </Sheet>
  );
}

/** Hook für Bestätigungsdialoge. */
export function useConfirm(): [ReactNode, (o: ConfirmOptions) => Promise<boolean>] {
  const [state, setState] = useState<{ opts: ConfirmOptions; resolve: (v: boolean) => void } | null>(null);
  const node = state ? (
    <Confirm
      opts={state.opts}
      onDone={(ok) => {
        state.resolve(ok);
        setState(null);
      }}
    />
  ) : null;
  const ask = (opts: ConfirmOptions) => new Promise<boolean>((resolve) => setState({ opts, resolve }));
  return [node, ask];
}

export function Toast({ text, onDone }: { text: string | null; onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!text) return;
    const t = setTimeout(() => done.current(), 2600);
    return () => clearTimeout(t);
  }, [text]);
  if (!text) return null;
  return (
    <div className="toast" role="status">
      <span className="chip" style={{ background: '#0E1A14', color: '#FFFFFF', padding: '10px 16px', fontSize: 14, whiteSpace: 'normal', textAlign: 'center' }}>
        {text}
      </span>
    </div>
  );
}

/** Sekündlicher Takt für Uhren. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Zahl antippen → direkt eintippen. */
export function EditableNumber({
  value, onCommit, className, style, label, decimals = true,
}: { value: string; onCommit: (text: string) => void; className?: string; style?: CSSProperties; label: string; decimals?: boolean }) {
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) ref.current?.select();
  }, [editing]);
  if (editing) {
    return (
      <input
        ref={ref}
        aria-label={label}
        defaultValue={value}
        inputMode={decimals ? 'decimal' : 'numeric'}
        className={className}
        onBlur={(e) => {
          onCommit(e.currentTarget.value);
          setEditing(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        style={{ ...style, width: '100%', border: 0, background: 'rgba(14,26,20,.05)', borderRadius: 12, outline: 'none', padding: 0, color: '#0E1A14' }}
      />
    );
  }
  return (
    <button className={`a ${className ?? ''}`} aria-label={`${label}: ${value}, antippen zum Eingeben`} onClick={() => setEditing(true)} style={{ ...style, textAlign: 'left' }}>
      {value}
    </button>
  );
}

/** Umleiten nach dem Rendern (kein Seiteneffekt im Render). */
export function Redirect({ to }: { to: string }) {
  useEffect(() => {
    go(to, true);
  }, [to]);
  return <div className="screen plain" />;
}

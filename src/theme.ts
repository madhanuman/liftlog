import type { CSSProperties } from 'react';

/** Design-Tokens (SPEC Abschnitt 8). Gleiche Werte wie die CSS-Variablen in styles.css. */
export const C = {
  ink: '#0E1A14',
  ink2: '#3E4D45',
  text2: '#56655C',
  text3: '#5E6D65', // Design: #6E7D74, etwas dunkler für Kontrast ≥ 4.5 : 1 (Hinweise im Gym gut lesbar)
  text4: '#8E9C93',
  onDark2: '#B9C6BE',
  phText: '#2F4237',
  bg: '#F4F1E7',
  white: '#FFFFFF',
  lime: '#D6FF3D',
  limeDark: '#B8E62A',
  down: '#A33A0C',
  downBg: '#FFE1D1',
  ok: '#2F6B4A',
  neutralBg: 'rgba(14,26,20,.06)',
} as const;

/** Chip-Farben für ↑ / → / ↓ */
export const TONE: Record<'up' | 'hold' | 'down', CSSProperties> = {
  up: { background: C.lime },
  hold: { background: C.neutralBg, color: C.ink2 },
  down: { background: C.downBg, color: C.down },
};

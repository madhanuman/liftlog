import type { CSSProperties, ReactNode } from 'react';
import { useImage } from '../data/images';
import type { Focus } from '../types';

interface Props {
  file: string | null | undefined;
  focus?: Focus | null;
  /** Standard-Ausschnitt aus dem Design, z.B. «center 35%» */
  pos?: string;
  as?: 'div' | 'span';
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  plain?: boolean;
}

export function focusPos(focus: Focus | null | undefined, fallback = 'center 30%'): string {
  return focus ? `${focus.x}% ${focus.y}%` : fallback;
}

/** Bildfeld: Platzhalter-Verlauf `.ph`, bis das Bild aus liftlog-data geladen ist. */
export function Img({ file, focus, pos, as = 'span', className = '', style, children, plain }: Props) {
  const url = useImage(file);
  const Tag = as;
  return (
    <Tag
      className={`${plain ? '' : 'ph '}im ${className}`.trim()}
      style={{
        display: 'block',
        ...style,
        ...(url ? { backgroundImage: `url(${url})` } : {}),
        backgroundPosition: focusPos(focus, pos),
      }}
    >
      {children}
    </Tag>
  );
}

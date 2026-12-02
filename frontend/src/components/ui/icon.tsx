import type { SVGAttributes } from 'react';
import { ICONS, type IconName } from './icons.generated';

export type { IconName };

export interface IconProps extends Omit<SVGAttributes<SVGSVGElement>, 'children'> {
  name: IconName;
  /** Dimensione CSS (default 1.5rem: cresce con il testo ingrandito). */
  size?: string | number;
  /** Se presente l'icona è informativa; altrimenti è decorativa e nascosta ai lettori di schermo. */
  title?: string;
}

export function Icon({ name, size = '1.5rem', title, ...rest }: IconProps) {
  const { viewBox, d } = ICONS[name];
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={viewBox}
      width={size}
      height={size}
      fill="currentColor"
      focusable="false"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      <path d={d} />
    </svg>
  );
}

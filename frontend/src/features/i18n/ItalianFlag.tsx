import type { SVGAttributes } from 'react';

/** Bandiera italiana come SVG in linea (l'emoji cambia aspetto da un dispositivo all'altro). Decorativa. */
export function ItalianFlag({ size = 28, ...rest }: { size?: number } & SVGAttributes<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 36 36"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <defs>
        <clipPath id="ecoqui-flag-it-clip">
          <circle cx="18" cy="18" r="17" />
        </clipPath>
      </defs>
      <g clipPath="url(#ecoqui-flag-it-clip)">
        <rect x="0" y="0" width="12" height="36" fill="#009246" />
        <rect x="12" y="0" width="12" height="36" fill="#ffffff" />
        <rect x="24" y="0" width="12" height="36" fill="#ce2b37" />
      </g>
      <circle cx="18" cy="18" r="17" fill="none" stroke="rgba(0,0,0,0.18)" strokeWidth="1" />
    </svg>
  );
}

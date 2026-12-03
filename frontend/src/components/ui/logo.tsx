import Image from 'next/image';

export interface LogoMarkProps {
  size?: number;
  className?: string;
  /**
   * "3d": sfumature, bevel e ombra (per gli usi grandi). "header": 3D semplificato (sfumatura, riflesso, foglia
   * e badge, senza ombre), nitido a 32-40 px. "flat": simbolo piatto.
   * Default: 3D completo da 48 px in su, 3D semplificato sotto: il marchio è sempre tridimensionale.
   */
  variant?: 'flat' | 'header' | '3d';
}

/** Simbolo Ecoqui (public/brand/logo-mark*.svg). Decorativo: il nome è nel testo accanto o nel link. */
export function LogoMark({ size = 36, className, variant }: LogoMarkProps) {
  const style = variant ?? (size >= 48 ? '3d' : 'header');
  const src = {
    '3d': '/brand/logo-mark-3d.svg',
    header: '/brand/logo-mark-3d-header.svg',
    flat: '/brand/logo-mark.svg',
  }[style];
  return (
    <Image
      src={src}
      alt=""
      width={size}
      height={size}
      className={className}
    />
  );
}

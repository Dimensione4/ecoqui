import Image from 'next/image';

export interface LogoMarkProps {
  size?: number;
  className?: string;
  /**
   * "3d": sfumature, bevel e ombra (per gli usi grandi). "flat": simbolo piatto, nitido anche a poche decine di pixel.
   * Default: 3D da 48 px in su, piatto sotto.
   */
  variant?: 'flat' | '3d';
}

/** Simbolo Ecoqui (public/brand/logo-mark*.svg). Decorativo: il nome è nel testo accanto o nel link. */
export function LogoMark({ size = 36, className, variant }: LogoMarkProps) {
  const style = variant ?? (size >= 48 ? '3d' : 'flat');
  return (
    <Image
      src={style === '3d' ? '/brand/logo-mark-3d.svg' : '/brand/logo-mark.svg'}
      alt=""
      width={size}
      height={size}
      className={className}
    />
  );
}

import { cn } from '@/lib/cn';
import { ICONS_3D, type Icon3DName } from './icon3d-map';

export type { Icon3DName };

export interface Icon3DProps {
  name: Icon3DName;
  /** Lato in pixel CSS. Sempre dichiarato: nessun salto di layout al caricamento. */
  size?: number;
  /** Se presente l'illustrazione è informativa; altrimenti è decorativa (alt vuoto). */
  label?: string;
  /** Per le illustrazioni "sopra la piega": caricamento immediato invece che lazy. */
  priority?: boolean;
  className?: string;
}

/**
 * Illustrazione 3D (WebP 128/256 px, ~3-6 KB l'una). Un normale <img> con srcSet: sono file statici
 * già ottimizzati, non serve passare dall'ottimizzatore di immagini.
 */
export function Icon3D({ name, size = 48, label, priority = false, className }: Icon3DProps) {
  const base = `/icons3d/${ICONS_3D[name]}`;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- WebP statico già ottimizzato in public/
    <img
      src={`${base}-${size > 64 ? 256 : 128}.webp`}
      srcSet={`${base}-128.webp 128w, ${base}-256.webp 256w`}
      sizes={`${size}px`}
      width={size}
      height={size}
      alt={label ?? ''}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
      className={cn('inline-block shrink-0 select-none object-contain', className)}
    />
  );
}

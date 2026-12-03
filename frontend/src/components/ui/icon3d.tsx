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
 * Illustrazione 3D (WebP 96/192/384 px, 1-14 KB l'una). Un normale <img> con srcSet: sono file statici
 * già ottimizzati, non serve passare dall'ottimizzatore di immagini. Da 28 px in su: sotto questa
 * soglia i dettagli si perdono e va usata l'icona a linea (<Icon>).
 */
export function Icon3D({ name, size = 48, label, priority = false, className }: Icon3DProps) {
  const base = `/icons3d/${ICONS_3D[name]}`;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- WebP statico già ottimizzato in public/
    <img
      src={`${base}-${size > 96 ? 384 : size > 48 ? 192 : 96}.webp`}
      srcSet={`${base}-96.webp 96w, ${base}-192.webp 192w, ${base}-384.webp 384w`}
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

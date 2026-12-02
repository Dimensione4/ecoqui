import Image from 'next/image';

/** Simbolo Ecoqui (public/brand/logo-mark.svg). Decorativo: il nome è nel testo accanto o nel link. */
export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <Image src="/brand/logo-mark.svg" alt="" width={size} height={size} className={className} />
  );
}

import type { CSSProperties } from 'react';
import { cn } from '@/lib/cn';
import type { WasteCategory } from '@/lib/api/schemas';
import { Icon, type IconName } from './icon';

type Tone = 'green' | 'gold' | 'graphite' | 'red';

/** Pennellate disegnate a mano (viewBox 24x24, riempimento pieno, fori con fill-rule evenodd). */
const GLYPHS = {
  glass:
    'M10 2h4v2.2c0 .9.4 1.7 1.1 2.3l.3.3C16.3 7.6 17 8.7 17 10v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V10c0-1.3.7-2.4 1.6-3.2l.3-.3C9.6 5.9 10 5.1 10 4.2V2zm-1 10v5h6v-5H9z',
  metal:
    'M7 4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v1H7V4zm0 3h10v13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V7zm2 4v1.6h6V11H9zm0 3.4V16h6v-1.6H9z',
  tyres:
    'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 6.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z',
  construction:
    'M2.5 5h8.6v4H2.5V5zm10.4 0h8.6v4h-8.6V5zM2.5 10h4.3v4H2.5v-4zm6.1 0h6.8v4H8.6v-4zm8.6 0h4.3v4h-4.3v-4zM2.5 15h8.6v4H2.5v-4zm10.4 0h8.6v4h-8.6v-4z',
} as const;

type Glyph = { kind: 'icon'; name: IconName } | { kind: 'path'; d: string };

const CATEGORY_LOOK: Record<WasteCategory, { tone: Tone; glyph: Glyph }> = {
  plastic: { tone: 'green', glyph: { kind: 'icon', name: 'recycling' } },
  paper: { tone: 'green', glyph: { kind: 'icon', name: 'description' } },
  organic: { tone: 'green', glyph: { kind: 'icon', name: 'eco' } },
  glass: { tone: 'gold', glyph: { kind: 'path', d: GLYPHS.glass } },
  metal: { tone: 'gold', glyph: { kind: 'path', d: GLYPHS.metal } },
  bulky: { tone: 'gold', glyph: { kind: 'icon', name: 'chair' } },
  construction: { tone: 'gold', glyph: { kind: 'path', d: GLYPHS.construction } },
  residual: { tone: 'graphite', glyph: { kind: 'icon', name: 'delete' } },
  weee: { tone: 'graphite', glyph: { kind: 'icon', name: 'devices_other' } },
  tyres: { tone: 'graphite', glyph: { kind: 'path', d: GLYPHS.tyres } },
  mixed: { tone: 'graphite', glyph: { kind: 'icon', name: 'layers' } },
  unknown: { tone: 'graphite', glyph: { kind: 'icon', name: 'info' } },
  hazardous: { tone: 'red', glyph: { kind: 'icon', name: 'warning' } },
};

// Stessa famiglia del set 3D: grafite e oro come nelle illustrazioni, verde e rosso del marchio.
const TONES: Record<Tone, { face: string; glyph: string; plain: string }> = {
  green: {
    face: 'linear-gradient(150deg, #3fb36a 0%, #137333 55%, #0a4a22 100%)',
    glyph: '#ffffff',
    plain: '#137333',
  },
  gold: {
    face: 'linear-gradient(150deg, #f6d977 0%, #d8a634 52%, #a8761a 100%)',
    glyph: '#2a2418',
    plain: '#8a5f10',
  },
  graphite: {
    face: 'linear-gradient(150deg, #5a6173 0%, #3a4050 52%, #232733 100%)',
    glyph: '#f3d27a',
    plain: '#3a4050',
  },
  red: {
    face: 'linear-gradient(150deg, #ef6a55 0%, #c5322a 55%, #8a1d17 100%)',
    glyph: '#ffffff',
    plain: '#b3261e',
  },
};

export interface CategoryTileProps {
  category: WasteCategory;
  /** Lato in pixel CSS. Fino a 24 px resta solo il simbolo (senza tessera): a quella scala il rilievo si impasta. */
  size?: number;
  /** Se presente è informativa; altrimenti decorativa (il nome della categoria sta nel testo accanto). */
  label?: string;
  className?: string;
}

/**
 * Tessera 3D della categoria di rifiuto, in CSS/SVG: nitida a ogni scala e senza byte di immagine.
 * Superficie sfumata, luce dall'alto a sinistra, bordo interno chiaro e ombra morbida come le illustrazioni 3D.
 */
export function CategoryTile({ category, size = 40, label, className }: CategoryTileProps) {
  const { tone, glyph } = CATEGORY_LOOK[category];
  const colors = TONES[tone];
  const plain = size <= 24;
  const glyphSize = plain ? size : Math.round(size * 0.58);
  const symbol =
    glyph.kind === 'icon' ? (
      <Icon name={glyph.name} size={glyphSize} />
    ) : (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width={glyphSize}
        height={glyphSize}
        fill="currentColor"
        focusable="false"
        aria-hidden="true"
      >
        <path fillRule="evenodd" d={glyph.d} />
      </svg>
    );
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const };

  if (plain) {
    return (
      <span
        {...a11y}
        className={cn('inline-flex shrink-0 items-center justify-center', className)}
        style={{ width: size, height: size, color: colors.plain }}
      >
        {symbol}
      </span>
    );
  }

  const style: CSSProperties = {
    width: size,
    height: size,
    borderRadius: Math.round(size * 0.3),
    backgroundImage: colors.face,
    color: colors.glyph,
    boxShadow:
      'inset 0 1px 0 rgba(255,255,255,0.55), inset 0 -2px 3px rgba(0,0,0,0.28), 0 0 0 1px rgba(0,0,0,0.14), 0 3px 6px -1px rgba(20,30,24,0.28)',
  };
  return (
    <span
      {...a11y}
      className={cn('relative inline-flex shrink-0 items-center justify-center overflow-hidden', className)}
      style={style}
    >
      {/* riflesso morbido sulla metà alta */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1/2"
        style={{ backgroundImage: 'linear-gradient(to bottom, rgba(255,255,255,0.30), rgba(255,255,255,0))' }}
      />
      <span className="relative inline-flex drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">{symbol}</span>
    </span>
  );
}

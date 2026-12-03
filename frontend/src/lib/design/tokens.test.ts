import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  flattenTokens,
  generateTokens,
  opaqueFallback,
  toRem,
} from '../../../scripts/build-tokens.mjs';
import {
  brandColors,
  colors,
  glass,
  spacing,
  statusColors,
  typography,
  wasteColors,
} from './tokens';

const read = (relative: string) =>
  readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8');
const source = JSON.parse(read('../../../design-tokens/tokens.json')) as Record<
  string,
  Record<string, unknown>
>;
const generated = generateTokens(source);

describe('generatore di token: CSS coerente con tokens.json', () => {
  it('ogni colore del JSON diventa una variabile --color-* con lo stesso valore', () => {
    const leaves = flattenTokens(source.color as Record<string, unknown>, [], 'color');
    expect(leaves.length).toBeGreaterThan(50);
    for (const leaf of leaves) {
      const name = leaf.path.join('-');
      expect(generated.css, name).toContain(`--color-${name}: ${leaf.value};`);
    }
  });

  it('le spaziature non collidono con le taglie di Tailwind (max-w-md resta 28rem)', () => {
    // In Tailwind v4 un token --spacing-md ridefinirebbe max-w-md / w-md a 1rem
    // e schiaccerebbe i contenitori (bug visto negli screenshot del 2026-12-02).
    expect(generated.css).not.toMatch(/--spacing-(xs|sm|md|lg|xl|[2-7]xl):/);
    expect(generated.css).toContain('--spacing-space-md: 1rem;');
  });

  it('spaziature e raggi sono in rem (seguono il testo ingrandito)', () => {
    expect(generated.css).toContain('--spacing-touch-target: 3rem;');
    expect(generated.css).toContain('--spacing-gutter: 1rem;');
    expect(generated.css).toContain('--radius-xs: 0.25rem;');
    expect(generated.css).toContain('--radius-sm: 0.5rem;');
    expect(generated.css).toContain('--radius-md: 1rem;');
    expect(generated.css).toContain('--radius-lg: 2rem;');
    expect(generated.css).toContain('--radius-xl: 3rem;');
    expect(generated.css).toContain('--radius-full: 9999px;');
  });

  it('la tipografia converte px in rem e mantiene peso e tracking', () => {
    expect(generated.css).toContain('--text-display-lg: 2.75rem;');
    expect(generated.css).toContain('--text-display-lg--line-height: 3.25rem;');
    expect(generated.css).toContain('--text-body-lg: 1.0625rem;');
    expect(generated.css).toContain('--text-body-lg--letter-spacing: -0.01em;');
    expect(generated.css).toContain('@utility type-headline-lg-mobile');
  });

  it('i font usano la variabile di next/font con ripiego sul nome della famiglia', () => {
    expect(generated.css).toContain(
      '--font-display: var(--font-bricolage-grotesque, "Bricolage Grotesque"), system-ui, sans-serif;',
    );
    expect(generated.css).toContain(
      '--font-body: var(--font-atkinson-hyperlegible-next, "Atkinson Hyperlegible Next"), system-ui, sans-serif;',
    );
  });

  it('genera i tre livelli di vetro con ripiego senza backdrop-filter', () => {
    for (const level of ['1', '2', '3']) {
      const g = source.glass?.[`level-${level}`] as {
        background: string;
        blur: string;
        stroke: string;
        shadow: string;
      };
      const start = generated.css.indexOf(`@utility glass-${level} {`);
      expect(start, `glass-${level}`).toBeGreaterThan(-1);
      const block = generated.css.slice(start, generated.css.indexOf('\n}\n', start));
      expect(block).toContain(`backdrop-filter: blur(${g.blur});`);
      expect(block).toContain(`background: ${g.background};`); // dentro @supports
      expect(block).toContain(`border: 1px solid ${g.stroke};`);
      expect(block).toContain(`box-shadow: ${g.shadow};`);
      // il ripiego è dichiarato PRIMA di @supports ed è più opaco
      const fallback = block.slice(0, block.indexOf('@supports'));
      expect(fallback).toContain(`background: ${opaqueFallback(g.background)};`);
      expect(block).toContain('@media (prefers-reduced-transparency: reduce)');
    }
  });

  it('breakpoint ed easing arrivano dal JSON', () => {
    expect(generated.css).toContain('--breakpoint-tablet: 600px;');
    expect(generated.css).toContain('--breakpoint-desktop: 1024px;');
    expect(generated.css).toContain('--ease-standard: cubic-bezier(0.2, 0, 0, 1);');
    expect(generated.css).toContain('--motion-duration-base: 250ms;');
    expect(generated.css).toContain('--size-container-max: 1280px;');
  });
});

describe('generatore di token: TS coerente con tokens.json', () => {
  it("l'oggetto TS ha gli stessi colori, categorie e stati del JSON", () => {
    const c = source.color as Record<string, Record<string, { $value: string }>>;
    expect(colors.primary).toBe('#005823');
    expect(colors['primary-container']).toBe('#137333');
    expect(colors.background).toBe('#f7f9ff');
    for (const [key, token] of Object.entries(c.waste ?? {})) {
      expect(wasteColors[key as keyof typeof wasteColors], key).toBe(token.$value);
      expect(colors[`waste-${key}` as keyof typeof colors], key).toBe(token.$value);
    }
    for (const [key, token] of Object.entries(c.status ?? {})) {
      expect(statusColors[key as keyof typeof statusColors], key).toBe(token.$value);
    }
    expect(brandColors['mint-wash']).toBe('#e6f4ea');
  });

  it('spaziature, vetro e tipografia coincidono', () => {
    expect(spacing['touch-target']).toBe('48px');
    expect(glass['level-2'].blur).toBe('20px');
    expect(typography['title-md']).toMatchObject({
      fontFamily: 'Atkinson Hyperlegible Next',
      fontSizePx: 17,
      lineHeightPx: 26,
      fontWeight: 600,
    });
    expect(typography['display-lg'].fontFamily).toBe('Bricolage Grotesque');
  });
});

describe('file generati committati', () => {
  it('src/styles/tokens.css è aggiornato rispetto a tokens.json (rigenerare con `pnpm tokens`)', () => {
    expect(read('../../styles/tokens.css')).toBe(generated.css);
  });

  it('src/lib/design/tokens.ts è aggiornato rispetto a tokens.json', () => {
    expect(read('./tokens.ts')).toBe(generated.ts);
  });
});

describe('helper', () => {
  it('toRem converte i px e lascia stare il resto', () => {
    expect(toRem('48px')).toBe('3rem');
    expect(toRem('11px')).toBe('0.6875rem');
    expect(toRem('0.5rem')).toBe('0.5rem');
  });

  it("opaqueFallback alza l'opacità senza superare 0.98", () => {
    expect(opaqueFallback('rgba(255,255,255,0.65)')).toBe('rgba(255,255,255,0.95)');
    expect(opaqueFallback('rgba(255,255,255,0.92)')).toBe('rgba(255,255,255,0.98)');
  });
});

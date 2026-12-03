import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WASTE_CATEGORIES } from '@/lib/api/schemas';
import { CategoryTile } from './category-tile';
import { Icon3D } from './icon3d';
import { ICONS_3D } from './icon3d-map';

// pnpm test gira dalla cartella frontend/
const dir = `${resolve(process.cwd(), 'public/icons3d')}/`;

describe('illustrazioni 3D', () => {
  it('ogni nome mappato ha i file a 96, 192 e 384 px', () => {
    for (const [name, file] of Object.entries(ICONS_3D)) {
      for (const side of [96, 192, 384]) {
        expect(existsSync(`${dir}${file}-${side}.webp`), `${name} ${side}`).toBe(true);
      }
    }
  });

  it('non ci sono file orfani e il peso totale resta sotto i 600 KB', () => {
    const used = new Set(Object.values(ICONS_3D));
    let bytes = 0;
    for (const entry of readdirSync(dir)) {
      if (!entry.endsWith('.webp')) continue;
      expect(used.has(entry.replace(/-(96|192|384)\.webp$/, '') as never), entry).toBe(true);
      bytes += statSync(`${dir}${entry}`).size;
    }
    expect(bytes).toBeLessThan(600 * 1024);
  });

  it('licenze e attribuzioni presenti (3dicons CC0 e avatar Fluent MIT)', () => {
    expect(readFileSync(`${dir}LICENSE-3DICONS.txt`, 'utf8')).toContain('CC0');
    expect(existsSync(`${dir}LICENSE-FLUENT-EMOJI.txt`)).toBe(true);
  });

  it('ogni categoria di rifiuto ha la sua tessera, informativa solo con label', () => {
    for (const category of WASTE_CATEGORIES) {
      const { container, unmount } = render(<CategoryTile category={category} size={40} />);
      expect(container.querySelector('svg'), category).not.toBeNull();
      expect(container.firstElementChild?.getAttribute('aria-hidden'), category).toBe('true');
      unmount();
    }
    const { container } = render(<CategoryTile category="glass" label="Vetro" />);
    expect(container.firstElementChild?.getAttribute('aria-label')).toBe('Vetro');
  });

  it('a 24 px o meno resta solo il simbolo, senza tessera', () => {
    const { container } = render(<CategoryTile category="plastic" size={22} />);
    expect(container.firstElementChild?.getAttribute('style')).not.toContain('gradient');
  });

  it('è decorativa di default e informativa con label', () => {
    const { container, rerender } = render(<Icon3D name="camera" size={48} />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('alt')).toBe('');
    expect(img?.getAttribute('width')).toBe('48');
    expect(img?.getAttribute('loading')).toBe('lazy');
    rerender(<Icon3D name="camera" size={112} label="Fotocamera" />);
    expect(container.querySelector('img')?.getAttribute('alt')).toBe('Fotocamera');
    expect(container.querySelector('img')?.getAttribute('src')).toContain('-384.webp');
  });
});

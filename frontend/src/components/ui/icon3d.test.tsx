import { existsSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WASTE_CATEGORIES } from '@/lib/api/schemas';
import { Icon3D } from './icon3d';
import { CATEGORY_ICON_3D, ICONS_3D } from './icon3d-map';

// pnpm test gira dalla cartella frontend/
const dir = `${resolve(process.cwd(), 'public/icons3d')}/`;

describe('illustrazioni 3D', () => {
  it('ogni nome mappato ha i file a 128 e 256 px', () => {
    for (const [name, file] of Object.entries(ICONS_3D)) {
      for (const side of [128, 256]) {
        expect(existsSync(`${dir}${file}-${side}.webp`), `${name} ${side}`).toBe(true);
      }
    }
  });

  it('non ci sono file orfani e il peso totale resta sotto i 600 KB', () => {
    const used = new Set(Object.values(ICONS_3D));
    let bytes = 0;
    for (const entry of readdirSync(dir)) {
      if (!entry.endsWith('.webp')) continue;
      expect(used.has(entry.replace(/-(128|256)\.webp$/, '') as never), entry).toBe(true);
      bytes += statSync(`${dir}${entry}`).size;
    }
    expect(bytes).toBeLessThan(600 * 1024);
  });

  it('licenza MIT e attribuzione presenti', () => {
    expect(existsSync(`${dir}LICENSE-FLUENT-EMOJI.txt`)).toBe(true);
  });

  it('ogni categoria di rifiuto ha la sua illustrazione', () => {
    for (const category of WASTE_CATEGORIES) {
      expect(ICONS_3D[CATEGORY_ICON_3D[category]], category).toBeDefined();
    }
  });

  it('è decorativa di default e informativa con label', () => {
    const { container, rerender } = render(<Icon3D name="camera" size={48} />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('alt')).toBe('');
    expect(img?.getAttribute('width')).toBe('48');
    expect(img?.getAttribute('loading')).toBe('lazy');
    rerender(<Icon3D name="camera" size={96} label="Fotocamera" />);
    expect(container.querySelector('img')?.getAttribute('alt')).toBe('Fotocamera');
    expect(container.querySelector('img')?.getAttribute('src')).toContain('-256.webp');
  });
});

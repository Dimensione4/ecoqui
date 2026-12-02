import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  GREEN,
  MARK_LAYERS,
  markSvg,
  logoSvg,
  renderMark,
} from '../../../scripts/lib/logo-geometry.mjs';
import { PNG_SIGNATURE, crc32, encodePng } from '../../../scripts/lib/png.mjs';

const file = (relative: string) => readFileSync(fileURLToPath(new URL(relative, import.meta.url)));

/** Decodifica minimale: verifica firma, CRC di ogni chunk e restituisce IHDR + pixel grezzi. */
function decode(png: Buffer) {
  expect(png.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
  let offset = 8;
  const idat: Buffer[] = [];
  let width = 0;
  let height = 0;
  const types: string[] = [];
  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.subarray(offset + 4, offset + 8).toString('ascii');
    const data = png.subarray(offset + 8, offset + 8 + length);
    const crc = png.readUInt32BE(offset + 8 + length);
    expect(crc32(png.subarray(offset + 4, offset + 8 + length)), `CRC ${type}`).toBe(crc);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      expect(data[8]).toBe(8);
      expect(data[9]).toBe(2);
    }
    if (type === 'IDAT') idat.push(data);
    types.push(type);
    offset += 12 + length;
  }
  return { width, height, types, raw: inflateSync(Buffer.concat(idat)) };
}

describe('encoder PNG', () => {
  it('crc32 coincide con il valore noto di "123456789"', () => {
    expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
  });

  it('produce un PNG valido che si decodifica negli stessi pixel', () => {
    const rgb = new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0, 255, 10, 20, 30]);
    const decoded = decode(encodePng(2, 2, rgb));
    expect(decoded).toMatchObject({ width: 2, height: 2, types: ['IHDR', 'IDAT', 'IEND'] });
    // 2 righe da (1 byte di filtro + 6 byte di pixel)
    expect([...decoded.raw]).toEqual([0, 255, 0, 0, 0, 255, 0, 0, 0, 0, 255, 10, 20, 30]);
  });

  it('rifiuta un buffer di dimensione sbagliata', () => {
    expect(() => encodePng(2, 2, new Uint8Array(5))).toThrow();
  });
});

describe('logo', () => {
  it('SVG del simbolo: verde #137333, un solo viewBox, accessibile', () => {
    const svg = markSvg();
    expect(svg).toContain(`fill="${GREEN}"`);
    expect(svg).toContain('viewBox=');
    expect(svg).toContain('<title');
    expect((svg.match(/<path /g) ?? []).length).toBe(MARK_LAYERS.length);
    expect(logoSvg()).toContain('>ecoqui</text>');
  });

  it('i file committati coincidono con la geometria', () => {
    expect(file('../../../public/brand/logo-mark.svg').toString()).toBe(markSvg());
    expect(file('../../../public/brand/logo.svg').toString()).toBe(logoSvg());
  });

  it('il raster ha sfondo bianco agli angoli e una buona parte di verde', () => {
    const size = 48;
    const rgb = renderMark({ size, heightFraction: 0.8 });
    expect([...rgb.subarray(0, 3)]).toEqual([255, 255, 255]);
    let green = 0;
    for (let i = 0; i < rgb.length; i += 3) {
      if (rgb[i] === 0x13 && rgb[i + 1] === 0x73 && rgb[i + 2] === 0x33) green++;
    }
    const share = green / (size * size);
    expect(share).toBeGreaterThan(0.2);
    expect(share).toBeLessThan(0.6);
  });

  it('le icone PWA committate sono PNG validi delle dimensioni dichiarate nel manifest', () => {
    for (const [path, side] of [
      ['../../../public/icons/icon-192.png', 192],
      ['../../../public/icons/icon-512.png', 512],
      ['../../../public/icons/maskable-512.png', 512],
      ['../../app/apple-icon.png', 180],
    ] as const) {
      const decoded = decode(file(path));
      expect(decoded.width, path).toBe(side);
      expect(decoded.height, path).toBe(side);
    }
  });
});

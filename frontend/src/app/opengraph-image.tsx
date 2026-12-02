import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import it from '../../messages/it.json';

export const alt = 'Ecoqui: segnala i rifiuti abbandonati';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** Immagine Open Graph/Twitter 1200x630: simbolo, nome e slogan. Font di sistema di Satori, nessuna richiesta esterna. */
export default async function OpengraphImage() {
  const mark = await readFile(join(process.cwd(), 'public/brand/logo-mark.svg'));
  const src = `data:image/svg+xml;base64,${mark.toString('base64')}`;

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: 56,
        padding: '0 96px',
        background: 'linear-gradient(135deg, #e6f4ea 0%, #f7f9ff 60%, #ffffff 100%)',
        color: '#005823',
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- Satori (ImageResponse), non il DOM */}
      <img src={src} width={280} height={280} alt="" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ fontSize: 132, fontWeight: 800, color: '#137333', lineHeight: 1 }}>
          ecoqui
        </div>
        <div style={{ fontSize: 46, lineHeight: 1.25, color: '#181c20', maxWidth: 640 }}>
          {it.meta.tagline}
        </div>
        <div style={{ fontSize: 30, color: '#3f493f' }}>Bariano (BG)</div>
      </div>
    </div>,
    size,
  );
}

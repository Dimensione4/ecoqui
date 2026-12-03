import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test } from '@playwright/test';

/**
 * Galleria visiva per la revisione del design (workflow "Screenshot").
 * Non è un test di regressione: salva le schermate mobili in docs/screenshots/.
 */
const OUT = path.resolve(__dirname, '../../docs/screenshots');

const PAGES = [
  { name: '01-home-mappa', url: '/' },
  { name: '02-segnala', url: '/segnala' },
  { name: '03-accedi', url: '/accedi' },
  { name: '04-comuni', url: '/comuni' },
  { name: '05-attivita', url: '/attivita' },
  { name: '06-profilo', url: '/profilo' },
  { name: '07-offline', url: '/offline' },
  { name: '08-note-legali', url: '/note-legali' },
  { name: '09-comune', url: '/comune' },
  { name: '10-benvenuto', url: '/benvenuto' },
];

test.describe('galleria', () => {
  test.skip(!process.env.SCREENSHOTS, 'solo nel workflow Screenshot');

  for (const page of PAGES) {
    test(page.name, async ({ page: p }, info) => {
      mkdirSync(OUT, { recursive: true });
      const problems: string[] = [];
      p.on('console', (msg) => {
        if (msg.type() === 'error' || msg.type() === 'warning') problems.push(`[${msg.type()}] ${msg.text()}`);
      });
      p.on('pageerror', (err) => problems.push(`[pageerror] ${err.message}`));
      p.on('requestfailed', (req) =>
        problems.push(`[requestfailed] ${req.url()} ${req.failure()?.errorText ?? ''}`),
      );
      p.on('response', (res) => {
        if (res.status() >= 400) problems.push(`[http ${res.status()}] ${res.url()}`);
      });
      const response = await p.goto(page.url, { waitUntil: 'networkidle' });
      expect(response?.status() ?? 0).toBeLessThan(500);
      await p.waitForTimeout(4000); // tile della mappa e font
      const diag = await p.evaluate(() => {
        const box = (sel: string) => {
          const el = document.querySelector(sel);
          if (!el) return `${sel}: assente`;
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return `${sel}: ${Math.round(r.width)}x${Math.round(r.height)} @${Math.round(r.top)} z=${cs.zIndex} pos=${cs.position} vis=${cs.visibility} op=${cs.opacity}`;
        };
        const gl = document.createElement('canvas').getContext('webgl2') ? 'webgl2 ok' : 'webgl2 NO';
        return [gl, box('.maplibregl-map'), box('.maplibregl-canvas'), box('main')].join('\n');
      });
      problems.push(`[diag]\n${diag}`);
      await p.screenshot({
        path: path.join(OUT, `${page.name}-${info.project.name}.png`),
        fullPage: true,
      });
      writeFileSync(path.join(OUT, `${page.name}-${info.project.name}.log`), problems.join('\n'));
    });
  }
});

/** Schermate che richiedono un'interazione: simulazione del Comune e passo 2 della segnalazione. */
const SAMPLE_PHOTO = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAPAAAAC0CAIAAAAl/ja/AAACQUlEQVR42u3cIRKCUBSGUXRYB4swuwhWQjKYDGaTwXWwCLOLcCVmA1hE3/s5JyPzBr+5Xoqb421oIMXWI0DQIGgQNAgaQYOgQdAgaBA0ggZBg6BB0CBoBA2CBkGDoEHQCBoEDYIGQYOgETQIGgQNggZBI2gQNAgaBA2CRtAgaBA0CJp1az2ChfS7fv6C8TF6SoKuO+Kpi8Ut6IpTnvq4rAVdd8dTd1O2l8Lqa/7NnU1o/hOcJcSEzqnZqBZ0bGGaFnRaW5oWdFpVmhZ0Wk+aFnRaSZoWdFpDmhZ0Wj2aFjSCNp4LHoSGtKDTitG0oBE0CNq+4ZyCBkGvfuwZ0oJG0CBoELSV1BotaBA0ggZBQ+OPZmY9x/tSt67zBWu5B9L1exMaBA2CBkEjaBB0ja6ngzMLGgQNggZBJ6+kFmhBI2hD2jkFDYIGQa/y19y+IeicYtQsaARtSBc5CI1nQefUo2ZB5zSkZkHnlKRmQef0pGZB51SlZkHntKVmQecUpuZmDf+cVEjTw/kiZRPaqFazCV1801+Z1joWdMgSImVBl76EfIxbxIK2YeOlEEGDoEHQIGgQNIIGQYOgQdAgaAQNggZBg6BB0AgaBA2CBkGDoBE0CBoEDYJG0CBoEDQIGgSNoEHQIGgQNAgaQYOgQdAgaBA0ggZBg6BB0CBoBA2CBkGDoOFdW+Ohu37vm8OERtAgaBA0CBoEjaBB0CBoEDQIGkGDoEHQIGgQNIIGQYOgQdAIGgQNggZBg6ARNAgaBA2LeAF96XDCLLgDSgAAAABJRU5ErkJggg==',
  'base64',
);

test.describe('galleria interattiva', () => {
  test.skip(!process.env.SCREENSHOTS, 'solo nel workflow Screenshot');

  test('11-comune-simulazione', async ({ page: p }, info) => {
    mkdirSync(OUT, { recursive: true });
    await p.goto('/comune', { waitUntil: 'networkidle' });
    await p.getByRole('switch', { name: 'Modalità simulazione' }).check({ force: true });
    await p.getByText('Dati simulati — non sono segnalazioni reali').waitFor();
    await p.waitForTimeout(800);
    await p.screenshot({
      path: path.join(OUT, `11-comune-simulazione-${info.project.name}.png`),
      fullPage: true,
    });
    await p.getByRole('radio', { name: 'Dopo la sagra' }).check({ force: true });
    await p.waitForTimeout(500);
    await p.screenshot({
      path: path.join(OUT, `12-comune-dopo-la-sagra-${info.project.name}.png`),
      fullPage: true,
    });
  });

  test('13-segnala-dettagli', async ({ page: p }, info) => {
    mkdirSync(OUT, { recursive: true });
    await p.goto('/segnala', { waitUntil: 'networkidle' });
    await p.locator('input[type=file][multiple]').setInputFiles({
      name: 'prova.png',
      mimeType: 'image/png',
      buffer: SAMPLE_PHOTO,
    });
    await p.getByRole('button', { name: 'Continua' }).click();
    await p.waitForTimeout(1200); // fine della transizione della barra di avanzamento
    await p.screenshot({
      path: path.join(OUT, `13-segnala-dettagli-${info.project.name}.png`),
      fullPage: true,
    });
    // selettore di categoria (tessere 3D): la pagina scorre in un contenitore, quindi si porta in vista
    await p.locator('input[name=category]').first().scrollIntoViewIfNeeded();
    await p.screenshot({ path: path.join(OUT, `13b-segnala-categorie-${info.project.name}.png`) });
  });

  test('14-segnala-pulsanti', async ({ page: p }, info) => {
    mkdirSync(OUT, { recursive: true });
    const lines: string[] = [];
    for (const width of [390, 1280]) {
      await p.setViewportSize({ width, height: 900 });
      await p.goto('/segnala', { waitUntil: 'networkidle' });
      await p.waitForTimeout(800);
      // misura: i due pulsanti devono avere stesse dimensioni, stessa icona e stessa linea di centro
      const geo = await p.evaluate(() =>
        [...document.querySelectorAll('label:has(input[type=file])')].map((el) => {
          const r = (e: Element | null) => {
            const b = e?.getBoundingClientRect();
            return b ? `${b.left.toFixed(1)},${b.top.toFixed(1)} ${b.width.toFixed(1)}x${b.height.toFixed(1)} cy=${(b.top + b.height / 2).toFixed(1)}` : 'assente';
          };
          return `btn ${r(el)} | icona ${r(el.querySelector('img'))} | testo ${r(el.querySelector('span:last-child'))}`;
        }),
      );
      lines.push(`width ${width}`, ...geo);
      await p.screenshot({
        path: path.join(OUT, `14-segnala-pulsanti-${width}-${info.project.name}.png`),
        fullPage: false,
      });
    }
    writeFileSync(path.join(OUT, `14-segnala-pulsanti-${info.project.name}.log`), lines.join('\n'));
  });
});

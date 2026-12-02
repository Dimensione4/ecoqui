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

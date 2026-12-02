import { expect, test } from '@playwright/test';

test.describe('pagine principali', () => {
  test('la home ha un solo h1, la navigazione e il selettore lingua disattivato', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'it');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);

    const nav = page.getByRole('navigation', { name: 'Navigazione principale' });
    for (const name of ['Mappa', 'Segnala', 'Attività', 'Profilo']) {
      await expect(nav.getByRole('link', { name })).toBeVisible();
    }
    await expect(page.getByRole('combobox', { name: 'Lingua' })).toBeDisabled();
  });

  test('la CSP ha un nonce e vieta i frame', async ({ page }) => {
    const response = await page.goto('/');
    const csp = response?.headers()['content-security-policy'] ?? '';
    expect(csp).toMatch(/script-src [^;]*'nonce-[A-Za-z0-9+/=]+'/);
    expect(csp).toContain("frame-ancestors 'none'");
  });

  test('la landing per i Comuni ha metadati SEO e dati strutturati', async ({ page }) => {
    await page.goto('/comuni');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    await expect(page.locator('link[rel="alternate"][hreflang="it"]')).toHaveCount(1);
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveCount(1);
    const jsonLd = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(jsonLd.some((t) => t.includes('"FAQPage"'))).toBe(true);
  });

  test('il flusso di segnalazione parte dal passo Foto', async ({ page }) => {
    await page.goto('/segnala');
    await expect(page.getByText('Passo 1 di 3')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continua' })).toBeDisabled();
  });

  test("l'accesso ha il toggle Accedi | Registrati", async ({ page }) => {
    await page.goto('/accedi');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Benvenuto in Ecoqui' }),
    ).toBeVisible();
    await page.getByText('Registrati', { exact: true }).click();
    await expect(page.getByLabel('Il tuo nome')).toBeVisible();
  });

  test('manifest e pagina offline rispondono', async ({ request }) => {
    const manifest = await request.get('/manifest.webmanifest');
    expect(manifest.ok()).toBe(true);
    expect((await manifest.json()).display).toBe('standalone');
    expect((await request.get('/offline')).ok()).toBe(true);
    expect((await request.get('/robots.txt')).ok()).toBe(true);
    expect((await request.get('/sitemap.xml')).ok()).toBe(true);
  });
});

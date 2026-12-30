import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { headersVasteBestanden } from '../src/lib/beveiligingsheaders.ts';
import { WCAG } from './normen.ts';

// Wie niet is ingelogd, komt van de voorpagina meteen op Inloggen.
test.describe('voorpagina zonder inlog', () => {
  test('is semantisch opgebouwd', async ({ page }) => {
    const antwoord = await page.goto('/');
    expect(antwoord?.status()).toBe(200);
    await expect(page).toHaveURL(/\/inloggen$/);
    await expect(page).toHaveTitle('Inloggen – Ledenplatform');
    await expect(page.locator('html')).toHaveAttribute('lang', 'nl');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('header')).toHaveCount(1);
    // Een gast ziet geen menu: alleen de bovenbalk met de naam.
    await expect(page.locator('nav')).toHaveCount(0);
    await expect(page.locator('main')).toHaveCount(1);
  });

  test('heeft geen toegankelijkheidsfouten volgens axe', async ({ page }) => {
    await page.goto('/');
    const resultaat = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(resultaat.violations).toEqual([]);
  });

  test('schuift niet opzij', async ({ page }) => {
    await page.goto('/');
    const teBreed = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(teBreed).toBe(false);
  });

  test('is met het toetsenbord te bereiken, met een zichtbare focus', async ({ page }) => {
    await page.goto('/');
    // De eerste Tab-stop slaat het menu over; daarna gaat Tab verder in de inhoud.
    await page.keyboard.press('Tab');
    const naarInhoud = page.getByRole('link', { name: 'Naar de inhoud' });
    await expect(naarInhoud).toBeFocused();
    await expect(naarInhoud).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.locator('#inhoud')).toBeFocused();
    await page.keyboard.press('Tab');
    const veld = page.getByLabel('E-mailadres');
    await expect(veld).toBeFocused();
    // toBeFocused zegt niets over zichtbaarheid (review PR1-08): controleer ook de focusrand zelf.
    // Een veld heeft een donkere rand met een ring erbuiten (veld.module.css); de knop erna de gewone focusrand.
    expect(await veld.evaluate((element) => getComputedStyle(element).boxShadow)).not.toBe('none');
    await page.keyboard.press('Tab');
    const knop = page.getByRole('main').getByRole('button').first();
    await expect(knop).toBeFocused();
    const rand = await knop.evaluate((element) => {
      const stijl = getComputedStyle(element);
      return { soort: stijl.outlineStyle, breedte: Number.parseFloat(stijl.outlineWidth) };
    });
    expect(rand.soort).not.toBe('none');
    expect(rand.breedte).toBeGreaterThanOrEqual(2);
  });

  test('stuurt de beveiligingsheaders mee', async ({ request }) => {
    const antwoord = await request.get('/');
    const headers = antwoord.headers();
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['strict-transport-security']).toContain('max-age=');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['x-powered-by']).toBeUndefined();
  });

  // De eigen computer stuurt de middleware niet door; met een andere hostnaam wel. Zo is de doorverwijzing ook in
  // workerd met OpenNext bewezen, vóór de uitrol (review F0-05 en PR14-05). Let op: zonder X-Forwarded-Proto
  // schrijft de lokale proxy van wrangler dev het adres in Location terug naar http (uitgeprobeerd 28-10-2026); met
  // de header laat hij het staan. De Worker ziet de aanvraag in beide gevallen als http en stuurt door. Online
  // controleert scripts/controleer-online.ts het exacte adres.
  test('stuurt http met een gewone hostnaam door naar https', async ({ request }) => {
    const antwoord = await request.get('/inloggen?fout=link', {
      headers: { host: 'leden.voorbeeld.test', 'x-forwarded-proto': 'https' },
      maxRedirects: 0,
    });
    expect(antwoord.status()).toBe(308);
    expect(antwoord.headers()['location']).toBe('https://leden.voorbeeld.test/inloggen?fout=link');
  });

  // Vaste bestanden serveert Cloudflare zonder de Worker; de headers uit next.config.ts komen daar niet mee
  // (review PR8-04). Ze krijgen hun eigen set uit public/_headers.
  test('stuurt de eigen beveiligingsheaders van vaste bestanden mee', async ({ request }) => {
    const html = await (await request.get('/')).text();
    const pad = /["'](\/_next\/static\/[^"']+\.js)["']/.exec(html)?.[1];
    expect(pad).toBeDefined();
    const antwoord = await request.get(pad ?? '');
    expect(antwoord.status()).toBe(200);
    const headers = antwoord.headers();
    for (const { key, value } of headersVasteBestanden()) {
      expect(headers[key.toLowerCase()], key).toBe(value);
    }
  });
});

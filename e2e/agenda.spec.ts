// De agenda-koppeling (UC-008): vanuit Mijn diensten naar het scherm, de feed als agendabestand, "gekoppeld" pas na het ophalen, en een
// nieuwe link die de oude laat vervallen. Wat er in de feed staat (zichtbaarheid, afmeldingen) bewijst de databasetest agenda_feed.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { nieuwAdres } from './inloggen-hulp.ts';
import { bevestigAdresVoor, maakLidMetRol, ruimLidOp } from './mfa-hulp.ts';
import { WCAG } from './normen.ts';

const aangemaakt: string[] = [];

test.afterAll(async () => {
  for (const uid of aangemaakt.splice(0)) await ruimLidOp(uid);
});

async function logInAlsLid(page: Page): Promise<void> {
  const email = nieuwAdres();
  aangemaakt.push(await maakLidMetRol(email));
  await page.goto(await bevestigAdresVoor(email));
  await page.getByRole('button', { name: 'Inloggen' }).click();
  await expect(page).toHaveURL(/\/mijn$/);
}

/** De feed-link zoals het scherm hem toont, met het adres van de testserver (het scherm bouwt hem met https). */
async function feedLink(page: Page): Promise<string> {
  const getoond = (await page.locator('code').textContent()) ?? '';
  const pad = new URL(getoond).pathname;
  expect(pad).toMatch(/^\/agenda\/[a-f0-9]{64}\.ics$/);
  return new URL(pad, page.url()).toString();
}

test('een lid zet de activiteiten in zijn agenda: link, feed, gekoppeld en een nieuwe link', async ({
  page,
}) => {
  await logInAlsLid(page);
  await page.goto('/programma/mijn');
  // Op een groot scherm de knop in de zijkolom, op een telefoon de hele kaart bovenaan.
  await page.locator('a[href="/agenda"]:visible').click();
  await expect(page).toHaveURL(/\/agenda$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Zet de activiteiten in je agenda');
  await expect(page.getByText('Je agenda is gekoppeld')).toHaveCount(0);

  const iphone = page.locator('a[href^="webcal:"]');
  await expect(iphone).toHaveAttribute('href', /^webcal:\/\/.+\/agenda\/[a-f0-9]{64}\.ics$/);
  await page.getByRole('radio', { name: /^Mijn diensten/ }).check();
  await expect(iphone).toHaveAttribute('href', /\.ics\?wat=diensten$/);

  await page.waitForLoadState('load');
  await page.evaluate(() => document.fonts.ready);
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

  const oud = await feedLink(page);
  const antwoord = await page.request.get(oud);
  expect(antwoord.status()).toBe(200);
  expect(antwoord.headers()['content-type']).toContain('text/calendar');
  expect(antwoord.headers()['cache-control']).toContain('no-store');
  expect(await antwoord.text()).toContain('BEGIN:VCALENDAR');

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Je agenda is gekoppeld');
  await expect(page.getByText(/^Voor het laatst bijgewerkt: vandaag/)).toBeVisible();
  // De feed is zonder keuze opgehaald, dus "Alle activiteiten" staat aan; de toestelkaarten zijn weg tot je iets anders kiest.
  await expect(page.getByRole('radio', { name: /^Alle activiteiten/ })).toBeChecked();
  await expect(page.locator('a[href^="webcal:"]')).toHaveCount(0);
  await page.getByRole('radio', { name: /^Mijn diensten/ }).check();
  await expect(page.getByText('Koppel je agenda hieronder opnieuw')).toBeVisible();
  await expect(page.locator('a[href^="webcal:"]')).toHaveAttribute('href', /\.ics\?wat=diensten$/);

  await page.getByRole('button', { name: 'Nieuwe link maken' }).click();
  await expect(page).toHaveURL(/\/agenda\?nieuw=1$/);
  await expect(page.getByText('Je hebt een nieuwe link')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Zet de activiteiten in je agenda');
  expect((await page.request.get(oud)).status()).toBe(404);
  expect(await feedLink(page)).not.toBe(oud);
});

test('na de link kopiëren en na een tik staat de volgende stap op een eigen scherm', async ({ page }) => {
  await logInAlsLid(page);
  await page.goto('/agenda?stap=bevestigen');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bevestig op je telefoon');
  await expect(page.getByRole('link', { name: 'Terug naar Mijn diensten' })).toBeVisible();
  await page.goto('/agenda?stap=gekopieerd');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Link gekopieerd');
  await page.getByRole('link', { name: 'Terug naar agenda' }).click();
  await expect(page).toHaveURL(/\/agenda$/);
});

test('een onbekend of vreemd token geeft 404, zonder in te loggen', async ({ request }) => {
  expect((await request.get(`/agenda/${'0'.repeat(64)}.ics`)).status()).toBe(404);
  expect((await request.get('/agenda/kort.ics')).status()).toBe(404);
});

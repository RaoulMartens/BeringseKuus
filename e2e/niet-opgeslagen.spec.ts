// Weggaan met niet-opgeslagen wijzigingen (UC-004 AF-9): een link, de terugknop van de browser en "Alles ongedaan maken" vragen eerst
// "N wijzigingen weggooien?"; zonder wijzigingen komt er geen vraag. Er gaat niets naar de server: de database blijft zoals hij was.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import {
  lidIdVan,
  logInAlsBeheerder,
  maakTestlid,
  ruimActiviteitenOp,
  ruimTestledenOp,
} from './beheer-hulp.ts';
import { psql } from './database-hulp.ts';
import { kiesLid } from './kies-hulp.ts';
import { ruimLidOp } from './mfa-hulp.ts';
import { WCAG } from './normen.ts';

const kenmerk = `T${crypto.randomUUID().slice(0, 7)}`;
const aangemaakt: string[] = [];

test.afterAll(async () => {
  ruimActiviteitenOp(`E2E Weg % ${kenmerk}`);
  psql(`delete from public.wijzigingen_log where omschrijving like '%E2E Weg % ${kenmerk}%';`);
  ruimTestledenOp(kenmerk);
  for (const uid of aangemaakt.splice(0)) {
    psql(`delete from public.wijzigingen_log where rij_id = '${lidIdVan(uid)}';`);
    await ruimLidOp(uid);
  }
});

const vraag = (page: Page, titel: string) => page.getByRole('heading', { level: 1, name: titel });
const knop = (page: Page, naam: string) => page.getByRole('button', { name: naam, exact: true });
const terug = (page: Page) => page.getByRole('navigation', { name: 'Terug' }).getByRole('link');

function maakActiviteit(
  soort: string,
  status: 'concept' | 'gepubliceerd',
  werker: string,
): { id: string; naam: string } {
  const naam = `E2E Weg ${soort} ${kenmerk}`;
  const id = psql(`
    insert into public.activiteiten (naam, datum, starttijd, eindtijd, locatie, status)
    values ('${naam}', '2099-08-08', '20:00', '23:00', 'Oude zaal', '${status}') returning id;
  `)
    .trim()
    .split('\n')[0]!;
  psql(`insert into public.rol_slots (activiteit_id, rol_type, volgorde, bezetter_id) values
    ('${id}', 'eindverantwoordelijke', 0, null), ('${id}', 'werker', 1, '${werker}');`);
  return { id, naam };
}

test('een activiteit: de vraag bij een link en bij Terug in de browser, verder bewerken en weggooien', async ({
  page,
}) => {
  aangemaakt.push(await logInAlsBeheerder(page));
  const anna = maakTestlid('Anna', kenmerk);
  const bert = maakTestlid('Bert', kenmerk);
  const { id, naam } = maakActiviteit('stappen', 'gepubliceerd', anna.id);

  // Zonder wijziging: gewoon weg, zonder vraag.
  await page.goto(`/beheer/activiteiten/${id}`);
  await expect(knop(page, 'Alles ongedaan maken')).toHaveCount(0);
  await terug(page).click();
  await expect(page).toHaveURL(/\/beheer$/);

  await page.goto('/programma');
  await page.goto(`/beheer/activiteiten/${id}`);
  await page.getByLabel('Locatie *').fill('Nieuwe zaal');
  await expect(page.getByText('1 wijziging nog niet opgeslagen')).toBeVisible();
  await kiesLid(page.getByLabel('Werker 1', { exact: true }), bert.naam);
  await expect(page.getByText('2 wijzigingen nog niet opgeslagen')).toBeVisible();

  // Een link in de pagina: eerst de vraag, op dezelfde plek.
  await terug(page).click();
  await expect(vraag(page, '2 wijzigingen weggooien?')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/beheer/activiteiten/${id}$`));
  await expect(page.getByText('Locatie Oude zaal → Nieuwe zaal')).toBeVisible();
  await expect(page.getByText(`${anna.naam} vervangen door ${bert.naam} (Werker)`)).toBeVisible();
  await expect(page.getByText('Niemand heeft er bericht over gekregen.')).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

  // Verder bewerken: alles staat er nog.
  await knop(page, 'Verder bewerken').click();
  await expect(vraag(page, naam)).toBeVisible();
  await expect(page.getByLabel('Locatie *')).toHaveValue('Nieuwe zaal');
  await expect(page.getByLabel('Werker 1', { exact: true })).toHaveValue(bert.id);

  // De terugknop van de browser, twee keer achter elkaar: het formulier blijft bewaard.
  for (let keer = 0; keer < 2; keer += 1) {
    await page.goBack();
    await expect(vraag(page, '2 wijzigingen weggooien?')).toBeVisible();
    await knop(page, 'Verder bewerken').click();
    await expect(page.getByLabel('Locatie *')).toHaveValue('Nieuwe zaal');
  }

  // Weggooien na Terug: naar de vorige pagina, en er is niets opgeslagen.
  await page.goBack();
  await knop(page, 'Weggooien').click();
  await expect(page).toHaveURL(/\/programma$/);
  expect(psql(`select locatie || versie from public.activiteiten where id = '${id}';`).trim()).toBe(
    'Oude zaal1',
  );
});

test('alles ongedaan maken zet het formulier terug en opslaan vraagt niets', async ({ page }) => {
  aangemaakt.push(await logInAlsBeheerder(page));
  const anna = maakTestlid('Anne', kenmerk);
  const { id, naam } = maakActiviteit('ongedaan', 'gepubliceerd', anna.id);

  await page.goto(`/beheer/activiteiten/${id}`);
  await page.getByLabel('Locatie *').fill('Nieuwe zaal');
  await page.getByLabel('Werker 1', { exact: true }).selectOption({ label: 'Plek openlaten' });
  await knop(page, 'Alles ongedaan maken').click();
  await expect(page.getByText(`${anna.naam} eraf gehaald (Werker)`)).toBeVisible();
  await knop(page, 'Weggooien').click();
  await expect(vraag(page, naam)).toBeVisible();
  await expect(page.getByLabel('Locatie *')).toHaveValue('Oude zaal');
  await expect(page.getByLabel('Werker 1', { exact: true })).toHaveValue(anna.id);
  await expect(knop(page, 'Alles ongedaan maken')).toHaveCount(0);

  // Een wijziging met de hand terugzetten is geen wijziging meer.
  await page.getByLabel('Locatie *').fill('Andere zaal');
  await expect(page.getByText('1 wijziging nog niet opgeslagen')).toBeVisible();
  await page.getByLabel('Locatie *').fill('Oude zaal');
  await expect(knop(page, 'Alles ongedaan maken')).toHaveCount(0);
});

test('een concept opslaan gaat door zonder vraag', async ({ page }) => {
  aangemaakt.push(await logInAlsBeheerder(page));
  const anna = maakTestlid('Annie', kenmerk);
  const { id } = maakActiviteit('opslaan', 'concept', anna.id);
  await page.goto(`/beheer/activiteiten/${id}`);
  await page.getByLabel('Locatie *').fill('Nieuwe zaal');
  await expect(page.getByText('1 wijziging nog niet opgeslagen')).toBeVisible();
  await knop(page, 'Opslaan als concept').click();
  await expect(page).toHaveURL(/\/beheer\?opgeslagen=/);
  // Het overzicht zelf vraagt niets meer.
  await page.getByRole('link', { name: 'Programma' }).first().click();
  await expect(page).toHaveURL(/\/programma$/);
});

test('een nieuwe activiteit en een lid vragen het ook', async ({ page }) => {
  aangemaakt.push(await logInAlsBeheerder(page));
  await page.goto('/beheer/activiteiten/nieuw');
  await page.getByLabel('Naam *').fill('Jeugdmiddag');
  await terug(page).click();
  await expect(vraag(page, 'Nieuwe activiteit weggooien?')).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Jeugdmiddag' })).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
  await knop(page, 'Weggooien').click();
  await expect(page).toHaveURL(/\/beheer$/);

  const lid = maakTestlid('Truus', kenmerk);
  await page.goto(`/beheer/leden/${lid.id}`);
  await page.getByLabel('Mag BOB zijn').check();
  await terug(page).click();
  await expect(vraag(page, '1 wijziging weggooien?')).toBeVisible();
  await expect(page.getByText('“Mag BOB zijn” aangezet')).toBeVisible();
  await knop(page, 'Verder bewerken').click();
  await expect(page.getByLabel('Mag BOB zijn')).toBeChecked();
  await knop(page, 'Alles ongedaan maken').click();
  await knop(page, 'Weggooien').click();
  await expect(page.getByText('Niets gewijzigd')).toBeVisible();
  await expect(page.getByLabel('Mag BOB zijn')).not.toBeChecked();
});

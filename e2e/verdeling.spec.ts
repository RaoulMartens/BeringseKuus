// "Wie is aan de beurt?" (UC-012, FO 9.2, bouwgids 8.2), met echte gegevens: de tabel "Diensten en afmeldingen" (/beheer/verdeling), met de
// ingang op het beheeroverzicht, en de groep "Nog niet aan de beurt" in de keuzelijst. De telregels zelf staan in src/lib/verdeling.test.ts;
// deze tests bewijzen de kaart, de leesroute en het formulier. Elk seizoen van het raster ligt ver in de toekomst en elke schermbreedte
// heeft er een eigen, zodat de twee tests die tegelijk draaien elkaars activiteiten niet zien.
import { kiesLid } from './kies-hulp.ts';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import {
  logInAlsBeheerder,
  maakTestlid,
  ruimActiviteitenOp,
  ruimTestledenOp,
  voegPlekToe,
} from './beheer-hulp.ts';
import { psql } from './database-hulp.ts';
import { ruimLidOp } from './mfa-hulp.ts';
import { WCAG } from './normen.ts';

const kenmerk = `T${crypto.randomUUID().slice(0, 7)}`;
const aangemaakt: string[] = [];

/** Het beginjaar van het seizoen van deze schermbreedte. */
const seizoenVan = (project: string): number => (project === 'telefoon' ? 2068 : 2088);

test.afterAll(async () => {
  ruimActiviteitenOp(`E2E Verdeling % ${kenmerk}`);
  ruimTestledenOp(kenmerk);
  for (const uid of aangemaakt.splice(0)) await ruimLidOp(uid);
});

function maakActiviteit(
  naam: string,
  datum: string,
  opties: { status?: string; type?: string } = {},
): string {
  return psql(`
    insert into public.activiteiten (naam, datum, starttijd, eindtijd, locatie, status, type)
    values ('${naam}', '${datum}', '20:00', '23:00', 'Zaal', '${opties.status ?? 'gepubliceerd'}', '${opties.type ?? 'seizoen'}')
    returning id;
  `)
    .trim()
    .split('\n')[0]!;
}

function plek(activiteit: string, rol: string, lid: string): void {
  psql(
    `insert into public.rol_slots (activiteit_id, rol_type, bezetter_id) values ('${activiteit}', '${rol}', '${lid}');`,
  );
}

test('de tabel toont per lid de diensten en afmeldingen, de minste diensten eerst', async ({
  page,
}, info) => {
  const j = seizoenVan(info.project.name);
  aangemaakt.push(await logInAlsBeheerder(page));
  const nog = maakTestlid('NogNiet', kenmerk);
  const vaak = maakTestlid('Vaak', kenmerk);
  const geannuleerd = maakTestlid('Geannuleerd', kenmerk);
  const extern = maakTestlid('Helper', kenmerk, { extern: true });

  // Binnen het seizoen: Vaak is twee keer tapper (één gepubliceerd, één concept) één keer bij oud papier en één keer drankhaler; de bak telt niet mee.
  const een = maakActiviteit(`E2E Verdeling een ${kenmerk}`, `${j + 1}-02-05`);
  const twee = maakActiviteit(`E2E Verdeling twee ${kenmerk}`, `${j + 1}-02-06`, { status: 'concept' });
  const papier = maakActiviteit(`E2E Verdeling papier ${kenmerk}`, `${j + 1}-03-05`, { type: 'oud_papier' });
  const weg = maakActiviteit(`E2E Verdeling weg ${kenmerk}`, `${j + 1}-02-07`, { status: 'geannuleerd' });
  plek(een, 'tapper', vaak.id);
  plek(twee, 'tapper', vaak.id);
  plek(papier, 'werker', vaak.id);
  const halen = maakActiviteit(`E2E Verdeling halen ${kenmerk}`, `${j + 1}-02-08`);
  plek(halen, 'drankhaler', vaak.id);
  plek(weg, 'tapper', geannuleerd.id);
  plek(een, 'werker', extern.id);
  psql(`insert into public.rol_slots (activiteit_id, rol_type, bezetter_id, plek_label, volgorde)
        values ('${een}', 'bak', '${nog.id}', 'raadslid', 101);
        insert into public.afmeldingen (activiteit_id, lid_id) values ('${een}', '${nog.id}');`);

  // De ingang staat in een eigen kaart op het beheeroverzicht; het oude raster is weg.
  await page.goto('/beheer');
  await expect(page.getByRole('heading', { level: 2, name: 'Wie is aan de beurt?' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /^Diensten en afmeldingen/ })).toBeVisible();

  await page.goto(`/beheer/verdeling?seizoen=${j}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Diensten en afmeldingen' })).toBeVisible();
  const tabel = page.getByRole('table');
  const rij = (naam: string) =>
    tabel.getByRole('row').filter({ has: page.getByRole('link', { name: naam }) });
  // Geen dienst: de bak telt niet, een geannuleerde activiteit telt niet. Wel een afmelding.
  await expect(rij(nog.naam).locator('td').nth(1)).toHaveText('0');
  await expect(rij(nog.naam).locator('td').nth(2)).toHaveText('1');
  await expect(rij(geannuleerd.naam).locator('td').nth(1)).toHaveText('0');
  // Wel diensten: gewoon programma, concept, oud papier en drankhaler tellen mee; de uitsplitsing staat onder de naam.
  await expect(rij(vaak.naam).locator('td').nth(1)).toHaveText('4');
  await expect(rij(vaak.naam)).toContainText('1× drankhaler');
  // De minste diensten eerst.
  const namen = await tabel.getByRole('link').allTextContents();
  expect(namen.indexOf(nog.naam)).toBeLessThan(namen.indexOf(vaak.naam));
  // Een externe helper staat er niet in.
  await expect(tabel.getByText(extern.naam)).toHaveCount(0);

  // Sorteren op Afgemeld, het meest bovenaan.
  await tabel.getByRole('button', { name: 'Afgemeld' }).click();
  await tabel.getByRole('button', { name: 'Afgemeld' }).click();
  await expect(tabel.getByRole('columnheader', { name: /Afgemeld/ })).toHaveAttribute(
    'aria-sort',
    'descending',
  );
  // Zoeken op naam.
  await page.getByLabel('Zoek een lid').fill(vaak.naam);
  await expect(tabel.getByRole('link')).toHaveCount(1);

  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // Een lange regel met groepen breekt af: de aantallen blijven in beeld en de tabel schuift niet opzij.
  psql(`insert into public.lid_groep (lid_id, groep_id)
        select '${vaak.id}', id from public.groepen where naam not like 'E2E%' on conflict do nothing;`);
  await page.reload();
  await page.getByLabel('Zoek een lid').fill(vaak.naam);
  await expect(tabel.getByRole('link')).toHaveCount(1);
  expect(
    await tabel.evaluate((t) => (t.parentElement?.scrollWidth ?? 0) - (t.parentElement?.clientWidth ?? 0)),
  ).toBe(0);

  // Een rij opent het lid.
  await tabel.getByRole('link', { name: vaak.naam }).click();
  await expect(page).toHaveURL(new RegExp(`/beheer/leden/${vaak.id}`));
});

test('het lid laat zien welke diensten en afmeldingen achter de getallen zitten', async ({ page }) => {
  aangemaakt.push(await logInAlsBeheerder(page));
  const lid = maakTestlid('Achter', kenmerk);
  // Dit seizoen, rond vandaag; het begin van een seizoen is 1 september, dus de dag zelf valt er altijd in.
  const vandaag = psql('select intern.vandaag(clock_timestamp());').trim();
  const dienst = maakActiviteit(`E2E Verdeling dienst ${kenmerk}`, vandaag, { status: 'concept' });
  const af = maakActiviteit(`E2E Verdeling af ${kenmerk}`, vandaag);
  const leiding = maakActiviteit(`E2E Verdeling leiding ${kenmerk}`, vandaag);
  plek(dienst, 'drankhaler', lid.id);
  plek(leiding, 'eindverantwoordelijke', lid.id);
  psql(`insert into public.afmeldingen (activiteit_id, lid_id) values ('${af}', '${lid.id}');`);

  await page.goto(`/beheer/leden/${lid.id}`);
  await expect(page.getByRole('heading', { level: 3, name: '1 dienst', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: '1 afmelding', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /E2E Verdeling dienst .*drankhaler · concept/ })).toBeVisible();
  // Eindverantwoordelijke is geen dienst, maar blijft wel te zien.
  await expect(page.getByRole('heading', { name: 'Ook ingedeeld, telt hier niet mee' })).toBeVisible();
  await expect(page.getByRole('link', { name: /E2E Verdeling leiding/ })).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.getByRole('link', { name: /E2E Verdeling af/ }).click();
  await expect(page).toHaveURL(new RegExp(`/beheer/activiteiten/${af}`));
});

test('de kaart externe bijeenkomsten zegt één keer wat geldt en per bestuurslid alleen de stand', async ({
  page,
}, info) => {
  // Een seizoen ver in het verleden (per schermbreedte een eigen), zodat beide bijeenkomsten geweest zijn.
  const j = info.project.name === 'telefoon' ? 2003 : 2005;
  aangemaakt.push(await logInAlsBeheerder(page));
  const trouw = maakTestlid('Trouw', kenmerk);
  const weg = maakTestlid('Weg', kenmerk);
  const eerste = maakActiviteit(`E2E Verdeling receptie een ${kenmerk}`, `${j}-11-20`);
  const tweede = maakActiviteit(`E2E Verdeling receptie twee ${kenmerk}`, `${j + 1}-01-10`);
  psql(`
    update public.activiteiten set extern = true where id in ('${eerste}', '${tweede}');
    insert into public.lid_groep (lid_id, groep_id)
    select l, g.id from unnest(array['${trouw.id}', '${weg.id}']::uuid[]) l, public.groepen g where g.naam = 'Bestuur';
    insert into public.afmeldingen (activiteit_id, lid_id) values ('${tweede}', '${weg.id}');
  `);

  await page.goto(`/beheer?seizoen=${j}`);
  const kaart = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Bestuur: externe bijeenkomsten' }) });
  await expect(kaart.getByText('Minimaal 3 per seizoen. 2 geweest.')).toBeVisible();
  const rijTrouw = kaart.getByRole('listitem').filter({ hasText: trouw.naam });
  const rijWeg = kaart.getByRole('listitem').filter({ hasText: weg.naam });
  await expect(rijTrouw).toContainText('2 van 3');
  await expect(rijTrouw).not.toContainText('afgemeld');
  await expect(rijWeg).toContainText('1 van 3');
  await expect(rijWeg).toContainText('1 keer afgemeld');
  // Wie de minste heeft staat bovenaan.
  const namen = await kaart.getByRole('listitem').filter({ hasText: kenmerk }).allTextContents();
  expect(namen[0]).toContain(weg.naam);
});

test('de keuzelijst zet wie nog niet aan de beurt is geweest bovenaan in een eigen groep', async ({
  page,
}) => {
  aangemaakt.push(await logInAlsBeheerder(page));
  const lid = maakTestlid('Groep', kenmerk);

  await page.goto('/beheer/activiteiten/nieuw');
  await voegPlekToe(page, 'tapper');
  const veld = page.getByLabel('Nieuwe plek 1 van tapper', { exact: true });
  // De groep bestaat en bevat het lid zonder dienst; kiezen kan gewoon op naam.
  await expect(
    veld.locator('optgroup[label="Nog niet aan de beurt"] option', { hasText: lid.naam }),
  ).toHaveCount(1);
  await kiesLid(veld, lid.naam);
  await expect(veld.locator('option:checked')).toContainText(lid.naam);
});

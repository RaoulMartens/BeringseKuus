// Het bestuur (7-12-2026), met echte gegevens: aanwezigheid aanvinken bij de bus, en het oud papier-schema importeren uit een Excel-rooster. De regels zelf staan in de databasetests
// (aanwezigheid.test.sql en oud_papier_schema.test.sql) en de bestandslezer in src/lib/oudpapierimport.test.ts; deze test bewijst de schermen en de route ertussen.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import {
  lidIdVan,
  logInAlsBeheerder,
  maakTestlid,
  ruimActiviteitenOp,
  ruimTestledenOp,
} from './beheer-hulp.ts';
import { psql } from './database-hulp.ts';
import { ruimLidOp } from './mfa-hulp.ts';
import { WCAG } from './normen.ts';
import { maakXlsx } from './xlsx-hulp.ts';

const kenmerk = `T${crypto.randomUUID().slice(0, 7)}`;
const naam = `Bus ${kenmerk}`;
const aangemaakt: string[] = [];
// Een eigen jaar per run, ver weg: de twee projecten (computer en telefoon) draaien tegelijk en delen de database.
const JAAR = 2080 + Math.floor(Math.random() * 18);
const DAG1 = `${JAAR}-06-06`;
const DAG2 = `${JAAR}-07-04`;
const DAG3 = `${JAAR}-08-01`;

test.afterAll(async () => {
  psql(
    `delete from public.wijzigingen_log where omschrijving like '%${kenmerk}%' or omschrijving like '%Oud papier (%${JAAR})%';`,
  );
  ruimActiviteitenOp(`%${kenmerk}`);
  psql(
    `delete from public.activiteiten where type = 'oud_papier' and datum in ('${DAG1}', '${DAG2}', '${DAG3}');`,
  );
  psql(`delete from public.oud_papier_aangemaakt where datum in ('${DAG1}', '${DAG2}', '${DAG3}');`);
  ruimTestledenOp(kenmerk);
  for (const uid of aangemaakt.splice(0)) {
    psql(
      `delete from public.wijzigingen_log where rij_id = '${lidIdVan(uid)}' or door_lid_id = '${lidIdVan(uid)}';`,
    );
    await ruimLidOp(uid);
  }
});

test('het bestuur vinkt aan wie er in de bus zit, heen en terug', async ({ page }) => {
  aangemaakt.push(await logInAlsBeheerder(page));
  const truus = maakTestlid('Truus', kenmerk);
  const piet = maakTestlid('Piet', kenmerk);
  const activiteit = crypto.randomUUID();
  psql(`
    insert into public.activiteiten (id, naam, datum, starttijd, eindtijd, locatie, bus_vertrektijd, status)
    values ('${activiteit}', '${naam}', current_date + 30, '19:00', '23:00', 'Testzaal', '17:30', 'gepubliceerd');
    insert into public.rol_slots (activiteit_id, rol_type, bezetter_id, volgorde) values ('${activiteit}', 'tapper', '${truus.id}', 1);
  `);

  await page.goto(`/beheer/activiteiten/${activiteit}/aanwezigheid`);
  await expect(page.getByRole('heading', { level: 1, name: `Aanwezigheid: ${naam}` })).toBeVisible();
  // Met een bus twee momenten.
  await expect(page.getByRole('button', { name: /^Heen/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /^Terug/ })).toBeVisible();
  await expect(page.getByText(truus.naam)).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

  // Aanvinken gaat meteen naar de database; de teller loopt mee.
  await page.getByRole('checkbox', { name: new RegExp(truus.naam) }).check();
  await expect
    .poll(() =>
      psql(
        `select count(*) from public.aanwezigheid where activiteit_id = '${activiteit}' and moment = 'heen';`,
      ).trim(),
    )
    .toBe('1');
  await page.getByRole('button', { name: /^Nog niet aangevinkt/ }).click();
  await expect(page.getByText(truus.naam)).toHaveCount(0);

  // Terug is een eigen lijst.
  await page.getByRole('button', { name: /^Terug/ }).click();
  await page.getByRole('button', { name: /^Nog niet aangevinkt/ }).click();
  await page.getByRole('checkbox', { name: new RegExp(truus.naam) }).check();
  await expect
    .poll(() =>
      psql(
        `select count(*) from public.aanwezigheid where activiteit_id = '${activiteit}' and moment = 'terug';`,
      ).trim(),
    )
    .toBe('1');
  expect(piet.id).toBeTruthy();
});

test('het bestuur zet achteraf afmeldingen goed, ook bij een activiteit die al geweest is', async ({
  page,
}) => {
  aangemaakt.push(await logInAlsBeheerder(page));
  const lies = maakTestlid('Lies', kenmerk);
  const kees = maakTestlid('Kees', kenmerk);
  const activiteit = crypto.randomUUID();
  psql(`
    insert into public.activiteiten (id, naam, datum, starttijd, eindtijd, locatie, status)
    values ('${activiteit}', 'Geweest ${kenmerk}', current_date - 20, '19:00', '23:00', 'Testzaal', 'gepubliceerd');
    insert into public.rol_slots (activiteit_id, rol_type, bezetter_id, volgorde) values ('${activiteit}', 'tapper', '${kees.id}', 1);
  `);

  await page.goto(`/beheer/activiteiten/${activiteit}`);
  await page.getByRole('link', { name: 'Afmeldingen bijwerken' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: `Afmeldingen: Geweest ${kenmerk}` }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

  // Wie een plek heeft, kan niet worden afgemeld.
  await expect(page.getByRole('checkbox', { name: new RegExp(kees.naam) })).toBeDisabled();

  await page.getByRole('checkbox', { name: new RegExp(lies.naam) }).check();
  await expect
    .poll(() =>
      psql(
        `select count(*) from public.afmeldingen where activiteit_id = '${activiteit}' and lid_id = '${lies.id}';`,
      ).trim(),
    )
    .toBe('1');
  await page.getByRole('checkbox', { name: new RegExp(lies.naam) }).uncheck();
  await expect
    .poll(() => psql(`select count(*) from public.afmeldingen where activiteit_id = '${activiteit}';`).trim())
    .toBe('0');
});

test('het bestuur ziet hoe vaak ieder lid zich dit seizoen afmeldde', async ({ page }) => {
  aangemaakt.push(await logInAlsBeheerder(page));
  const lies = maakTestlid('Wendy', kenmerk);
  const activiteit = crypto.randomUUID();
  psql(`
    insert into public.activiteiten (id, naam, datum, starttijd, eindtijd, locatie, status)
    values ('${activiteit}', 'Totaal ${kenmerk}', current_date, '19:00', '23:00', 'Testzaal', 'gepubliceerd');
    insert into public.afmeldingen (activiteit_id, lid_id) values ('${activiteit}', '${lies.id}');
  `);

  await page.goto('/beheer');
  await page.getByRole('link', { name: /^Afmeldingen per lid/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Afmeldingen per lid' })).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

  const rij = page.locator('details').filter({ hasText: lies.naam });
  await expect(rij).toContainText('1 keer afgemeld');
  await rij.locator('summary').click();
  await expect(rij).toContainText(`Totaal ${kenmerk}`);
});

test('het oud papier-schema gaat in één keer in de concepten', async ({ page }) => {
  aangemaakt.push(await logInAlsBeheerder(page));
  const lid = maakTestlid('Rick', kenmerk);

  await page.goto('/beheer/activiteiten/bulk');
  await page.getByRole('link', { name: /Oud papier-schema/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Oud papier-schema importeren' })).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

  await page.locator('input[type=file]').setInputFiles({
    name: 'oud-papier.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: maakXlsx([
      [null, null, null, 'Ophalen Oud papier Aanvang 9.00 uur'],
      [String(JAAR), null, 'za 6 jun', 'za 4 jul'],
      [],
      ['Rick', kenmerk, 'x', null],
      ['Gast', `Buiten ${kenmerk}`, 'x', 'x'],
    ]),
  });

  // De controle: per dag wie, en wie geen lid is.
  await expect(page.getByText('3 indelingen op 2 dagen.')).toBeVisible();
  await expect(page.getByText(`Rick ${kenmerk}`).first()).toBeVisible();
  await expect(page.getByText('geen lid, wordt externe helper').first()).toBeVisible();
  await page.getByRole('button', { name: 'Indelen' }).click();

  await expect(page).toHaveURL(/\/beheer\?schemaingedeeld=3$/);
  await expect(page.getByText('3 indelingen uit het oud papier-schema.')).toBeVisible();
  expect(
    psql(
      `select count(*) from public.rol_slots s join public.activiteiten a on a.id = s.activiteit_id where a.type = 'oud_papier' and a.datum in ('${DAG1}', '${DAG2}') and s.rol_type = 'oud_papier_ophalen' and s.bezetter_id is not null;`,
    ).trim(),
  ).toBe('3');
  expect(
    psql(
      `select count(*) from public.leden where achternaam = 'Buiten ${kenmerk}' and type = 'extern';`,
    ).trim(),
  ).toBe('1');
  expect(psql(`select count(*) from public.rol_slots where bezetter_id = '${lid.id}';`).trim()).toBe('1');
});

test('het oud papier-schema gaat zonder knop in als alle namen leden zijn', async ({ page }) => {
  aangemaakt.push(await logInAlsBeheerder(page));
  const lid = maakTestlid('Rob', kenmerk);

  await page.goto('/beheer/activiteiten/bulk/oud-papier');
  await page.locator('input[type=file]').setInputFiles({
    name: 'oud-papier.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: maakXlsx([[null, null, null], [String(JAAR), null, 'za 1 aug'], [], ['Rob', kenmerk, 'x']]),
  });

  // Geen controlescherm en geen knop: de indeling staat er meteen.
  await expect(page).toHaveURL(/\/beheer\?schemaingedeeld=1$/);
  expect(
    psql(
      `select count(*) from public.rol_slots s join public.activiteiten a on a.id = s.activiteit_id where a.type = 'oud_papier' and a.datum = '${DAG3}' and s.bezetter_id = '${lid.id}';`,
    ).trim(),
  ).toBe('1');
});

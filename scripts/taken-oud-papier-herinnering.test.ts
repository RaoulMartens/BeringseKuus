import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { leesbareTijd, maakOudPapierMail, type OudPapierHerinnering } from '../taken/berichten.ts';
import { stuurOudPapierHerinneringen } from '../taken/worker.ts';

const echteFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = echteFetch;
});

const HERINNERING: OudPapierHerinnering = {
  activiteit_id: 'act-1',
  lid_id: 'lid-1',
  voornaam: 'Mark',
  email: 'mark@example.test',
  datum: '2027-02-05',
  tijd: '13:00:00',
  locatie: 'Kesselke',
};
const INSTELLINGEN = { siteUrl: 'https://site.example.test/', ondertekening: 'De vereniging' };
const GEHEIMEN = {
  SUPABASE_URL: 'https://db.example.test',
  SUPABASE_SECRET_KEY: 'geheim',
  POSTMARK_TOKEN: 'token',
  BERICHT_AFZENDER: 'Vereniging <mail@example.test>',
};

test('leesbareTijd: zonder voorloopnul en met een punt', () => {
  assert.equal(leesbareTijd('13:00:00'), '13.00');
  assert.equal(leesbareTijd('09:00:00'), '9.00');
  assert.equal(leesbareTijd('onzin'), 'onzin');
});

test('maakOudPapierMail: de tekst van de opdrachtgever, met dag, tijd en plek uit de activiteit', () => {
  const mail = maakOudPapierMail(HERINNERING, INSTELLINGEN);
  assert.equal(mail.onderwerp, 'Over 5 dagen: oud papier ophalen');
  assert.match(
    mail.tekst,
    /Jij bent over 5 dagen aan de beurt om oud papier op te halen: vrijdag 5 februari\. Je wordt om 13\.00 uur verwacht bij Kesselke\./,
  );
  assert.match(mail.tekst, /Succes en veel plezier!/);
  assert.match(mail.tekst, /Bekijk je dienst: https:\/\/site\.example\.test\/programma\/act-1/);
  assert.match(mail.html, /<strong>vrijdag 5 februari<\/strong>/);
});

test('maakOudPapierMail: wat niet is ingevuld, laat de zin weg', () => {
  const zonder = maakOudPapierMail(
    { ...HERINNERING, tijd: null, locatie: null },
    { ...INSTELLINGEN, siteUrl: null },
  );
  assert.doesNotMatch(zonder.tekst, /verwacht/);
  assert.doesNotMatch(zonder.tekst, /Bekijk je dienst/);
  const alleenPlek = maakOudPapierMail({ ...HERINNERING, tijd: null }, INSTELLINGEN);
  assert.match(alleenPlek.tekst, /Je wordt verwacht bij Kesselke\./);
});

test('herinnering: zonder schakelaar gebeurt er niets, ook niet met alle geheimen', async () => {
  let aangeroepen = false;
  globalThis.fetch = (async () => {
    aangeroepen = true;
    return new Response('[]');
  }) as typeof fetch;
  assert.deepEqual(await stuurOudPapierHerinneringen(GEHEIMEN), { verstuurd: 0, mislukt: 0 });
  assert.deepEqual(await stuurOudPapierHerinneringen({ ...GEHEIMEN, OUD_PAPIER_HERINNERING: 'ja' }), {
    verstuurd: 0,
    mislukt: 0,
  });
  assert.equal(aangeroepen, false);
});

test('herinnering aan: eerst vastleggen, dan mailen naar het lid, dan de stand bijwerken', async () => {
  const aanroepen: { url: string; body: string }[] = [];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    aanroepen.push({ url: String(url), body: String(init?.body ?? '') });
    if (String(url).endsWith('/rpc/oud_papier_herinneringen_claimen')) {
      return new Response(JSON.stringify([HERINNERING]), { headers: { 'content-type': 'application/json' } });
    }
    return new Response(null, { status: 200 });
  }) as typeof fetch;
  const uitkomst = await stuurOudPapierHerinneringen({ ...GEHEIMEN, OUD_PAPIER_HERINNERING: 'aan' });
  assert.deepEqual(uitkomst, { verstuurd: 1, mislukt: 0 });
  assert.equal(aanroepen[0]?.url, 'https://db.example.test/rest/v1/rpc/oud_papier_herinneringen_claimen');
  assert.deepEqual(JSON.parse(aanroepen[0]?.body ?? '{}'), { p_dagen: 5 });
  assert.equal(aanroepen[1]?.url, 'https://api.postmarkapp.com/email');
  assert.equal((JSON.parse(aanroepen[1]?.body ?? '{}') as { To: string }).To, 'mark@example.test');
  assert.match(
    aanroepen[2]?.url ?? '',
    /oud_papier_herinneringen\?activiteit_id=eq\.act-1&lid_id=eq\.lid-1$/,
  );
  assert.deepEqual(JSON.parse(aanroepen[2]?.body ?? '{}'), { status: 'verstuurd', fout: null });
});

test('herinnering aan: een mislukte mail wordt als mislukt vastgelegd en niet opnieuw geprobeerd', async () => {
  const urls: string[] = [];
  const bodies: string[] = [];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    urls.push(String(url));
    bodies.push(String(init?.body ?? ''));
    if (String(url).endsWith('/rpc/oud_papier_herinneringen_claimen')) {
      return new Response(JSON.stringify([HERINNERING]), { headers: { 'content-type': 'application/json' } });
    }
    if (String(url).includes('postmarkapp')) return new Response('nee', { status: 422 });
    return new Response(null, { status: 200 });
  }) as typeof fetch;
  const uitkomst = await stuurOudPapierHerinneringen({ ...GEHEIMEN, OUD_PAPIER_HERINNERING: 'aan' });
  assert.deepEqual(uitkomst, { verstuurd: 0, mislukt: 1 });
  assert.equal(urls.filter((url) => url.includes('postmarkapp')).length, 1);
  assert.deepEqual(JSON.parse(bodies[2] ?? '{}'), { status: 'mislukt', fout: 'postmark_422' });
});

test('herinnering test: één proefmail naar het testadres, niets vastgelegd', async () => {
  const urls: string[] = [];
  const bodies: string[] = [];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    urls.push(String(url));
    bodies.push(String(init?.body ?? ''));
    if (String(url).endsWith('/rpc/oud_papier_herinneringen_voorbeeld')) {
      const dagen = (JSON.parse(String(init?.body)) as { p_dagen: number }).p_dagen;
      const rijen = dagen === 2 ? [HERINNERING, { ...HERINNERING, lid_id: 'lid-2' }] : [];
      return new Response(JSON.stringify(rijen), { headers: { 'content-type': 'application/json' } });
    }
    return new Response(null, { status: 200 });
  }) as typeof fetch;
  const uitkomst = await stuurOudPapierHerinneringen({
    ...GEHEIMEN,
    OUD_PAPIER_HERINNERING: 'test',
    OUD_PAPIER_HERINNERING_TEST_ADRES: 'ik@example.test',
  });
  assert.deepEqual(uitkomst, { verstuurd: 1, mislukt: 0 });
  assert.equal(urls.filter((url) => url.includes('claimen')).length, 0);
  assert.equal(urls.filter((url) => url.includes('oud_papier_herinneringen?')).length, 0);
  const mails = bodies
    .filter((_, i) => urls[i]?.includes('postmarkapp'))
    .map((body) => JSON.parse(body) as { To: string; Subject: string });
  assert.equal(mails.length, 1);
  assert.equal(mails[0]?.To, 'ik@example.test');
  assert.match(mails[0]?.Subject, /^\[TEST\] /);
});

test('herinnering test: zonder testadres gaat er niets uit', async () => {
  let aangeroepen = false;
  globalThis.fetch = (async () => {
    aangeroepen = true;
    return new Response('[]');
  }) as typeof fetch;
  assert.deepEqual(await stuurOudPapierHerinneringen({ ...GEHEIMEN, OUD_PAPIER_HERINNERING: 'test' }), {
    verstuurd: 0,
    mislukt: 0,
  });
  assert.equal(aangeroepen, false);
});

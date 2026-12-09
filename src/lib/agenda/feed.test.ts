import { describe, expect, it } from 'vitest';

import { leesFeed, maakAfspraak, omschrijving, type FeedRij } from './feed';
import { maakAgenda } from './ics';
import { androidLink, feedAdres, gekoppeldTekst, iphoneLink, toestelUit } from './koppeling';

const RIJ: FeedRij = {
  id: '3f1b7a52-8c1e-4d1b-9a6e-0c2a5b9e7d41',
  naam: 'Bonte Avond',
  begin: '2027-01-15T19:30',
  einde: '2027-01-16T01:11',
  verzameltijd: '19:30',
  starttijd: '20:11',
  bus_vertrektijd: '19:45',
  bus_locatie: 'de kerk',
  locatie: 'De Wieksjlaag',
  notitie: 'Rode kiel aan',
  versie: 4,
  bijgewerkt: '2026-12-08T10:00:00+00:00',
  rollen: ['Tapper'],
};

describe('agenda-feed', () => {
  it('leest het antwoord van de database en weigert een vreemde vorm', () => {
    expect(leesFeed({ gevonden: false })).toEqual({ gevonden: false });
    expect(leesFeed({ gevonden: true, activiteiten: [RIJ] })).toEqual({
      gevonden: true,
      activiteiten: [RIJ],
    });
    expect(() => leesFeed({ gevonden: true, activiteiten: [{ id: 'x' }] })).toThrow();
  });

  it('zet de avond in volgorde in de omschrijving, met je dienst en de notitie', () => {
    expect(omschrijving(RIJ)).toBe(
      'Verzamelen 19:30\nBus vertrekt 19:45, vanaf de kerk\nBegint 20:11\nJouw dienst: tapper\n\nRode kiel aan',
    );
  });

  it('maakt een afspraak met een vaste UID, je dienst in de titel en het volgnummer van de versie', () => {
    const afspraak = maakAfspraak(RIJ, 'https://voorbeeld.nl');
    expect(afspraak).toMatchObject({
      uid: `${RIJ.id}@ledenplatform`,
      titel: 'Bonte Avond (tapper)',
      begin: '2027-01-15T19:30',
      einde: '2027-01-16T01:11',
      locatie: 'De Wieksjlaag',
      url: `https://voorbeeld.nl/programma/${RIJ.id}`,
      volgnummer: 4,
    });
    const bestand = maakAgenda('Test', [afspraak], new Date('2026-12-08T12:00:00Z'));
    expect(bestand).toContain('SEQUENCE:4\r\n');
    expect(bestand).toContain('LAST-MODIFIED:20261208T100000Z\r\n');
    expect(bestand).toContain('DTSTART;TZID=Europe/Amsterdam:20270115T193000\r\n');
  });

  it('zonder dienst blijft de titel de naam', () => {
    expect(maakAfspraak({ ...RIJ, rollen: [] }, 'https://voorbeeld.nl').titel).toBe('Bonte Avond');
  });
});

describe('agenda-koppeling', () => {
  it('herkent het toestel voor de volgorde van de kaarten; een computer is onbekend', () => {
    expect(toestelUit('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('iphone');
    expect(toestelUit('Mozilla/5.0 (Linux; Android 15; Pixel 9)')).toBe('android');
    expect(toestelUit('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBeNull();
  });

  const adres = feedAdres('voorbeeld.nl', 'a'.repeat(64));

  it('geeft een webcal-link voor de iPhone, met of zonder de keuze voor diensten', () => {
    expect(iphoneLink(adres, 'alles')).toBe(`webcal://voorbeeld.nl/agenda/${'a'.repeat(64)}.ics`);
    expect(iphoneLink(adres, 'diensten')).toBe(
      `webcal://voorbeeld.nl/agenda/${'a'.repeat(64)}.ics?wat=diensten`,
    );
  });

  it('geeft voor Android de toevoegpagina van Google Agenda met de webcal-link erin', () => {
    expect(androidLink(adres, 'alles')).toBe(
      `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(iphoneLink(adres, 'alles'))}`,
    );
  });

  it('zegt vandaag of de datum, in Nederlandse tijd', () => {
    expect(gekoppeldTekst(new Date('2026-12-08T13:05:00Z'), new Date('2026-12-08T20:00:00Z'))).toBe(
      'Voor het laatst bijgewerkt: vandaag 14:05.',
    );
    expect(gekoppeldTekst(new Date('2026-12-07T13:05:00Z'), new Date('2026-12-08T20:00:00Z'))).toBe(
      'Voor het laatst bijgewerkt: 7 december 14:05.',
    );
  });
});

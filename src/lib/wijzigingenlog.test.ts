import { describe, expect, it } from 'vitest';

import {
  bakActiviteiten,
  dagKop,
  doelHref,
  groepeerPerDag,
  leesbaar,
  leesSoort,
  leesWijzigingen,
  metBaknaam,
  uurTekst,
  wijzigingenHref,
  type Wijziging,
} from './wijzigingenlog';

const NU = new Date('2027-01-21T12:00:00Z');
const ID = '11111111-1111-4111-8111-111111111111';

describe('het filter', () => {
  it('kent de vijf soorten en valt anders terug op alles', () => {
    expect(leesSoort('diensten')).toBe('diensten');
    expect(leesSoort(['leden', 'beheer'])).toBe('leden');
    expect(leesSoort('onzin')).toBe('alles');
    expect(leesSoort(undefined)).toBe('alles');
  });

  it('maakt de adressen: alleen wat afwijkt van de standaard staat erin', () => {
    expect(wijzigingenHref('alles')).toBe('/beheer/wijzigingen');
    expect(wijzigingenHref('diensten')).toBe('/beheer/wijzigingen?soort=diensten');
    expect(wijzigingenHref('alles', 40)).toBe('/beheer/wijzigingen?voor=40');
    expect(wijzigingenHref('leden', 40)).toBe('/beheer/wijzigingen?soort=leden&voor=40');
  });
});

describe('leesWijzigingen', () => {
  it('leest de regels en laat wat niet klopt weg', () => {
    const uit = leesWijzigingen([
      {
        id: 5,
        moment: '2027-01-21T10:00:00Z',
        door: 'Mark Hendriks',
        omschrijving: 'Iets',
        doel_soort: 'activiteit',
        doel_id: ID,
      },
      {
        id: 4,
        moment: '2027-01-21T09:00:00Z',
        door: 'Het systeem',
        omschrijving: 'Anders',
        doel_soort: null,
        doel_id: null,
      },
      { id: 'x' },
    ]);
    expect(uit).toHaveLength(2);
    expect(uit[0]?.doel).toEqual({ soort: 'activiteit', id: ID });
    expect(uit[1]?.doel).toBeNull();
  });

  it('geeft niets bij een antwoord dat geen lijst is', () => {
    expect(leesWijzigingen(null)).toEqual([]);
    expect(leesWijzigingen({})).toEqual([]);
  });

  it('linkt naar de activiteit of het lid, anders niet', () => {
    expect(doelHref({ doel: { soort: 'activiteit', id: ID } })).toBe(`/beheer/activiteiten/${ID}`);
    expect(doelHref({ doel: { soort: 'lid', id: ID } })).toBe(`/beheer/leden/${ID}`);
    expect(doelHref({ doel: { soort: 'afmeldingen', id: ID } })).toBe(
      `/beheer/activiteiten/${ID}/afmeldingen`,
    );
    expect(doelHref({ doel: null })).toBeNull();
  });
});

describe('leesbaar', () => {
  it('zet de code van een rol om in woorden', () => {
    expect(leesbaar('Truus Janssen ingedeeld als oud_papier_ophalen bij Oud papier (04-09-2027)')).toBe(
      'Truus Janssen ingedeeld voor oud papier ophalen bij Oud papier (04-09-2027)',
    );
    expect(leesbaar('Truus Janssen ingedeeld als drankhaler bij Optocht (07-02-2027)')).toBe(
      'Truus Janssen ingedeeld als drankhaler bij Optocht (07-02-2027)',
    );
    expect(leesbaar('Plek oud_papier_ophalen toegevoegd bij Oud papier (04-09-2027)')).toBe(
      'Plek voor oud papier ophalen toegevoegd bij Oud papier (04-09-2027)',
    );
    expect(leesbaar('Plek drankhaler weggehaald bij Optocht (07-02-2027)')).toBe(
      'Drankhaler-plek weggehaald bij Optocht (07-02-2027)',
    );
    expect(
      leesbaar(
        'Truus Janssen nam de dienst oud_papier_ophalen van Piet van Dam over bij Oud papier (04-09-2027)',
      ),
    ).toBe(
      'Truus Janssen nam de dienst oud papier ophalen van Piet van Dam over bij Oud papier (04-09-2027)',
    );
  });

  it('houdt een naam met "van" heel, ook in de naam van de activiteit', () => {
    expect(leesbaar('Piet van Dam van eten_verzorgen bij Jeugd van Vreuger middig (17-01-2027) af')).toBe(
      'Piet van Dam van eten verzorgen bij Jeugd van Vreuger middig (17-01-2027) af',
    );
  });

  it('noemt de velden zoals het formulier', () => {
    expect(leesbaar('Oud papier (04-09-2027): datum, eindtijd, afmeld_deadline gewijzigd')).toBe(
      'Oud papier (04-09-2027): datum, eindtijd, afmeld-deadline Raad van Elf gewijzigd',
    );
    expect(leesbaar('Optocht (07-02-2027): geen_vaste_tijd gewijzigd')).toBe(
      'Optocht (07-02-2027): geen vaste tijd gewijzigd',
    );
  });

  it('laat de rest zoals het is', () => {
    for (const regel of ['Optocht (07-02-2027) gepubliceerd', 'Optocht (07-02-2027): doelgroep gewijzigd'])
      expect(leesbaar(regel)).toBe(regel);
    expect(leesbaar('beheerder_sinds 2027 -> 2028')).toBe('Toegang van een beheerder bevestigd');
  });
});

describe('de bak', () => {
  const regel = (omschrijving: string, id: string | null = ID): Wijziging => ({
    id: 1,
    moment: '2027-01-21T10:00:00Z',
    door: 'A',
    omschrijving,
    doel: id ? { soort: 'activiteit', id } : null,
  });
  const activiteiten = [{ id: ID, naam: 'Bonte Avond', datum: '2027-01-15' }];

  it('vraagt elke activiteit één keer op, en alleen voor de bak', () => {
    expect(
      bakActiviteiten([regel('bak aan, 14 plekken'), regel('bak uit, 0 plekken'), regel('Iets')]),
    ).toEqual([ID]);
    expect(bakActiviteiten([regel('bak aan, 14 plekken', null)])).toEqual([]);
  });

  it('noemt de activiteit met de datum', () => {
    expect(metBaknaam(regel('bak aan, 14 plekken'), activiteiten).omschrijving).toBe(
      'Bak bijgewerkt bij Bonte Avond (15-01-2027), 14 plekken',
    );
    expect(metBaknaam(regel('bak uit, 0 plekken'), activiteiten).omschrijving).toBe(
      'Bak uitgezet bij Bonte Avond (15-01-2027)',
    );
    expect(metBaknaam(regel('bak aan, 14 plekken', null), activiteiten).omschrijving).toBe(
      'Bak bijgewerkt, 14 plekken',
    );
    expect(metBaknaam(regel('Iets'), activiteiten).omschrijving).toBe('Iets');
  });
});

describe('per dag', () => {
  const regel = (id: number, moment: string): Wijziging => ({
    id,
    moment,
    door: 'A',
    omschrijving: 'x',
    doel: null,
  });

  it('noemt vandaag en gisteren, daarna de dag in woorden', () => {
    expect(dagKop('2027-01-21T08:00:00Z', NU)).toBe('Vandaag');
    expect(dagKop('2027-01-20T08:00:00Z', NU)).toBe('Gisteren');
    expect(dagKop('2027-01-19T08:00:00Z', NU)).toBe('Dinsdag 19 januari');
  });

  it('rekent in de tijd van Nederland: kort na middernacht is al de volgende dag', () => {
    expect(dagKop('2027-01-20T23:30:00Z', NU)).toBe('Vandaag');
    expect(uurTekst('2027-01-20T23:30:00Z')).toBe('00:30');
    expect(uurTekst('2027-07-01T12:05:00Z')).toBe('14:05');
  });

  it('groepeert op dag, in de volgorde van binnenkomst', () => {
    const dagen = groepeerPerDag(
      [
        regel(5, '2027-01-21T10:00:00Z'),
        regel(4, '2027-01-21T09:00:00Z'),
        regel(3, '2027-01-20T10:00:00Z'),
        regel(2, '2027-01-19T10:00:00Z'),
      ],
      NU,
    );
    expect(dagen.map((d) => [d.kop, d.regels.length])).toEqual([
      ['Vandaag', 2],
      ['Gisteren', 1],
      ['Dinsdag 19 januari', 1],
    ]);
    expect(groepeerPerDag([], NU)).toEqual([]);
  });
});

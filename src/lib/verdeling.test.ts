import { describe, expect, it } from 'vitest';

import {
  apartTekst,
  dienstenTekst,
  maakVerdeling,
  telApart,
  telDiensten,
  trapVan,
  type VerdelingLid,
} from './verdeling';

const LEDEN: VerdelingLid[] = [
  { id: 'a', voornaam: 'Anna', achternaam: 'Smeets' },
  { id: 'b', voornaam: 'Bert', achternaam: 'Claessens' },
  { id: 'c', voornaam: 'Carla', achternaam: 'van der Jacobs' },
  { id: 'd', voornaam: 'Dirk', achternaam: 'Hendrikx' },
];

describe('telDiensten', () => {
  it('telt elke bezette plek van een lid', () => {
    const telling = telDiensten([{ lidId: 'a' }, { lidId: 'a' }, { lidId: 'b' }]);
    expect(telling.get('a')).toBe(2);
    expect(telling.get('b')).toBe(1);
    expect(telling.get('c')).toBeUndefined();
  });
});

describe('drankhaler en fotograaf apart', () => {
  const DIENSTEN = [
    { lidId: 'a', rol: 'tapper' },
    { lidId: 'a', rol: 'drankhaler' },
    { lidId: 'a', rol: 'drankhaler' },
    { lidId: 'b', rol: 'fotograaf' },
  ];

  it('telt drankhaler en fotograaf niet mee bij de gewone diensten', () => {
    const telling = telDiensten(DIENSTEN);
    expect(telling.get('a')).toBe(1);
    expect(telling.get('b')).toBeUndefined();
  });

  it('telt ze wel apart, per lid', () => {
    const apart = telApart(DIENSTEN);
    expect(apart.get('a')).toEqual({ drankhaler: 2, fotograaf: 0 });
    expect(apart.get('b')).toEqual({ drankhaler: 0, fotograaf: 1 });
    expect(apart.get('c')).toBeUndefined();
  });

  it('zet ze in de rijen van het overzicht en schrijft ze uit', () => {
    const rij = maakVerdeling(LEDEN, DIENSTEN).rijen.find((r) => r.lidId === 'a');
    expect(rij).toMatchObject({ aantal: 1, drankhaler: 2, fotograaf: 0 });
    expect(apartTekst({ drankhaler: 2, fotograaf: 1 })).toBe('2× drankhaler · 1× fotograaf');
    expect(apartTekst({ drankhaler: 0, fotograaf: 0 })).toBe('');
  });
});

describe('maakVerdeling', () => {
  it('zet de minste diensten eerst, gelijk op alfabet, en telt wie nog geen dienst heeft', () => {
    const verdeling = maakVerdeling(LEDEN, [{ lidId: 'a' }, { lidId: 'a' }, { lidId: 'a' }, { lidId: 'd' }]);
    expect(verdeling.rijen.map((rij) => [rij.naam, rij.aantal])).toEqual([
      ['Bert Claessens', 0],
      ['Carla van der Jacobs', 0],
      ['Dirk Hendrikx', 1],
      ['Anna Smeets', 3],
    ]);
    expect(verdeling.nogNiet).toBe(2);
  });

  it('geeft initialen zonder tussenvoegsel', () => {
    const verdeling = maakVerdeling(LEDEN, []);
    expect(verdeling.rijen.find((rij) => rij.lidId === 'c')?.initialen).toBe('CJ');
  });

  it('geeft een lege lijst zonder leden', () => {
    expect(maakVerdeling([], [{ lidId: 'x' }])).toEqual({ rijen: [], nogNiet: 0 });
  });
});

describe('trapVan en dienstenTekst', () => {
  it('kent drie trappen', () => {
    expect([0, 1, 2, 3, 9].map(trapVan)).toEqual(['geen', 'weinig', 'weinig', 'veel', 'veel']);
  });

  it('zegt het in woorden', () => {
    expect(dienstenTekst(0)).toBe('nog geen dienst dit seizoen');
    expect(dienstenTekst(1)).toBe('1 dienst dit seizoen');
    expect(dienstenTekst(4)).toBe('4 diensten dit seizoen');
  });
});

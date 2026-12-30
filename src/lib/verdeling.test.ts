import { describe, expect, it } from 'vitest';

import {
  apartTekst,
  externSamenvatting,
  externStand,
  maakExternOverzicht,
  maakIndeeltabel,
  maakSeizoensoverzicht,
  maakVerdeling,
  sorteerIndeeltabel,
  telApart,
  telDiensten,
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

describe('drankhaler en fotograaf', () => {
  const DIENSTEN = [
    { lidId: 'a', rol: 'tapper' },
    { lidId: 'a', rol: 'drankhaler' },
    { lidId: 'a', rol: 'drankhaler' },
    { lidId: 'b', rol: 'fotograaf' },
  ];

  it('telt drankhaler en fotograaf mee als dienst', () => {
    const telling = telDiensten(DIENSTEN);
    expect(telling.get('a')).toBe(3);
    expect(telling.get('b')).toBe(1);
  });

  it('geeft de uitsplitsing per lid', () => {
    const apart = telApart(DIENSTEN);
    expect(apart.get('a')).toEqual({ drankhaler: 2, fotograaf: 0 });
    expect(apart.get('b')).toEqual({ drankhaler: 0, fotograaf: 1 });
    expect(apart.get('c')).toBeUndefined();
  });

  it('zet ze in de rijen van het overzicht en schrijft ze uit', () => {
    const rij = maakVerdeling(LEDEN, DIENSTEN).rijen.find((r) => r.lidId === 'a');
    expect(rij).toMatchObject({ aantal: 3, drankhaler: 2, fotograaf: 0 });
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

describe('externe bijeenkomsten van het bestuur', () => {
  const bestuur: VerdelingLid[] = [
    { id: 'a', voornaam: 'Ad', achternaam: 'Aalbers' },
    { id: 'b', voornaam: 'Bo', achternaam: 'Bakker' },
  ];
  const bijeenkomsten = [
    { id: 'r1', datum: '2026-11-20' },
    { id: 'r2', datum: '2026-12-04' },
    { id: 'r3', datum: '2027-01-10' },
    { id: 'r4', datum: '2027-03-01' },
  ];

  it('telt alleen bijeenkomsten van vóór vandaag waarvoor het lid niet is afgemeld', () => {
    const rijen = maakExternOverzicht(
      bestuur,
      bijeenkomsten,
      [{ lidId: 'b', activiteitId: 'r1' }],
      '2027-01-21',
    );
    const ad = rijen.find((rij) => rij.lidId === 'a');
    const bo = rijen.find((rij) => rij.lidId === 'b');
    expect(ad).toMatchObject({ bijgewoond: 3, nogTeGaan: 1, klaar: true, afgemeld: 0 });
    expect(bo).toMatchObject({ bijgewoond: 2, nogTeGaan: 1, klaar: false, afgemeld: 1 });
  });

  it('zet wie er het minst heeft vooraan', () => {
    const rijen = maakExternOverzicht(
      bestuur,
      bijeenkomsten,
      [{ lidId: 'b', activiteitId: 'r1' }],
      '2027-01-21',
    );
    expect(rijen.map((rij) => rij.lidId)).toEqual(['b', 'a']);
  });

  it('telt een bijeenkomst van vandaag nog niet als bijgewoond', () => {
    const [rij] = maakExternOverzicht([bestuur[0]!], bijeenkomsten, [], '2027-01-10');
    expect(rij).toMatchObject({ bijgewoond: 2, nogTeGaan: 2 });
  });

  it('geeft per lid alleen de stand; meer dan 3 is 3 van 3', () => {
    expect(externStand({ bijgewoond: 1 })).toBe('1 van 3');
    expect(externStand({ bijgewoond: 0 })).toBe('0 van 3');
    expect(externStand({ bijgewoond: 4 })).toBe('3 van 3');
  });

  it('zegt één keer bovenaan wat voor iedereen geldt', () => {
    expect(externSamenvatting(bijeenkomsten, '2027-01-21')).toBe(
      'Minimaal 3 per seizoen. 3 geweest, nog 1 gepland.',
    );
    expect(externSamenvatting(bijeenkomsten, '2026-11-01')).toBe('Minimaal 3 per seizoen. Nog 4 gepland.');
    expect(externSamenvatting(bijeenkomsten, '2027-04-01')).toBe('Minimaal 3 per seizoen. 4 geweest.');
    expect(externSamenvatting([], '2027-04-01')).toBe('Minimaal 3 per seizoen.');
  });
});

describe('diensten en afmeldingen', () => {
  const leden = LEDEN.map((lid) => ({ ...lid, groepen: lid.id === 'a' ? ['Dames'] : [] }));
  const diensten = [
    { lidId: 'a', rol: 'tapper', datum: '2027-01-09' },
    { lidId: 'a', rol: 'ober', datum: '2026-12-05' },
    { lidId: 'a', rol: 'buffet', datum: '2027-02-06' },
    { lidId: 'a', rol: 'tapper', datum: '2027-01-21' },
    { lidId: 'b', rol: 'drankhaler', datum: '2027-02-05' },
  ];
  const rijen = maakIndeeltabel(leden, diensten, new Map([['c', 2]]), '2027-01-21');
  const rij = (id: string) => rijen.find((r) => r.lidId === id);

  it('telt de diensten met drankhaler en fotograaf, en de afmeldingen per lid', () => {
    expect(rij('a')).toMatchObject({ diensten: 4, afgemeld: 0, groepen: ['Dames'] });
    expect(rij('b')).toMatchObject({ diensten: 1, drankhaler: 1 });
    expect(rij('c')).toMatchObject({ diensten: 0, afgemeld: 2 });
  });

  it('kent de laatste dienst vóór vandaag en de volgende vanaf vandaag', () => {
    expect(rij('a')).toMatchObject({ laatste: '2027-01-09', volgende: '2027-01-21' });
    // Een drankhaler-dienst is ook een dienst voor de volgende.
    expect(rij('b')?.volgende).toBe('2027-02-05');
    expect(rij('d')).toMatchObject({ laatste: null, volgende: null });
  });

  it('zet de minste diensten eerst, gelijk op naam', () => {
    expect(rijen.map((r) => r.lidId)).toEqual(['c', 'd', 'b', 'a']);
  });

  it('sorteert op een kolom, beide kanten op', () => {
    expect(sorteerIndeeltabel(rijen, 'afgemeld', false)[0]?.lidId).toBe('c');
    expect(sorteerIndeeltabel(rijen, 'naam', false).map((r) => r.lidId)).toEqual(['d', 'c', 'b', 'a']);
  });

  it('zet een lege datum altijd achteraan', () => {
    expect(sorteerIndeeltabel(rijen, 'volgende', true).map((r) => r.lidId)).toEqual(['a', 'b', 'c', 'd']);
    expect(sorteerIndeeltabel(rijen, 'volgende', false).map((r) => r.lidId)).toEqual(['b', 'a', 'c', 'd']);
  });
});

describe('het seizoen van één lid', () => {
  const plek = (activiteitId: string, datum: string, rol: string) =>
    ({ activiteitId, naam: `Activiteit ${activiteitId}`, datum, rol, status: 'gepubliceerd' }) as const;
  const diensten = [
    plek('1', '2027-02-06', 'tapper'),
    plek('2', '2026-12-05', 'drankhaler'),
    plek('3', '2027-01-21', 'ober'),
    plek('4', '2027-01-09', 'tapper'),
  ];
  const komendePlekken = [diensten[0]!, diensten[2]!, plek('1', '2027-02-06', 'eindverantwoordelijke')];
  const overzicht = maakSeizoensoverzicht(diensten, komendePlekken, [], '2027-01-21');

  it('telt hetzelfde als de tabel', () => {
    expect(overzicht.aantal).toBe(4);
    expect(overzicht.komend.length + overzicht.geweest.length).toBe(4);
  });

  it('zet wat komt op volgorde en wat geweest is met de laatste bovenaan; vandaag komt nog', () => {
    expect(overzicht.komend.map((p) => p.activiteitId)).toEqual(['3', '1']);
    expect(overzicht.geweest.map((p) => p.activiteitId)).toEqual(['4', '2']);
  });

  it('houdt een komende plek die niet meetelt apart', () => {
    expect(overzicht.overig.map((p) => p.rol)).toEqual(['eindverantwoordelijke']);
  });
});

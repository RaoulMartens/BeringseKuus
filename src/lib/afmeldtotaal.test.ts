import { describe, expect, it } from 'vitest';

import { afgemeldTekst, maakAfmeldtotaal, seizoenTekst } from './afmeldtotaal';

describe('afmeldingen per lid', () => {
  const leden = [
    { id: 'a', voornaam: 'Truus', achternaam: 'Test' },
    { id: 'b', voornaam: 'Piet', achternaam: 'Test' },
    { id: 'c', voornaam: 'Anna', achternaam: 'Test' },
  ];
  const activiteiten = [
    { id: 'x', naam: 'Optocht', datum: '2027-02-07' },
    { id: 'y', naam: 'Bonte Avond', datum: '2027-01-15' },
  ];

  it('telt per lid, het vaakst afgemeld bovenaan, de activiteiten op datum', () => {
    const regels = maakAfmeldtotaal(leden, activiteiten, [
      { lidId: 'b', activiteitId: 'x' },
      { lidId: 'b', activiteitId: 'y' },
      { lidId: 'a', activiteitId: 'x' },
      { lidId: 'onbekend', activiteitId: 'x' },
      { lidId: 'a', activiteitId: 'ander-seizoen' },
    ]);
    expect(regels.map((r) => [r.lid.voornaam, r.activiteiten.length])).toEqual([
      ['Piet', 2],
      ['Truus', 1],
      ['Anna', 0],
    ]);
    expect(regels[0]?.activiteiten.map((a) => a.naam)).toEqual(['Bonte Avond', 'Optocht']);
  });

  it('zegt het in woorden', () => {
    expect(afgemeldTekst(0)).toBe('Niet afgemeld');
    expect(afgemeldTekst(3)).toBe('3 keer afgemeld');
    expect(seizoenTekst(2026)).toBe('2026/2027');
  });
});

import { describe, expect, it } from 'vitest';

import {
  isSchemaFout,
  leesAanvullen,
  leesKop,
  leesStandaard,
  leesSchema,
  leesSchemaControle,
  schemaDatumTekst,
  vertaalSchemafout,
} from './oudpapierimport';

const NU = new Date('2026-12-07T12:00:00Z');

describe('leesKop', () => {
  it('leest dag en maand, met of zonder weekdag en spatie', () => {
    expect(leesKop('za 7 feb')).toEqual({ dag: 7, maand: 2 });
    expect(leesKop('vr 31jul')).toEqual({ dag: 31, maand: 7 });
    expect(leesKop('za 4 apr ')).toEqual({ dag: 4, maand: 4 });
    expect(leesKop('vr 5 sept')).toEqual({ dag: 5, maand: 9 });
    expect(leesKop('za 3 febr')).toEqual({ dag: 3, maand: 2 });
    expect(leesKop('za 6 jan')).toEqual({ dag: 6, maand: 1 });
  });

  it('geeft niets bij wat geen datum is', () => {
    expect(leesKop('Ophalen Oud papier')).toBeNull();
    expect(leesKop('')).toBeNull();
    expect(leesKop(null)).toBeNull();
    expect(leesKop('za 40 feb')).toBeNull();
    expect(leesKop('za 7 xyz')).toBeNull();
  });
});

describe('leesSchema', () => {
  const rijen = [
    [null, null, null, 'Ophalen Oud papier Aanvang 9.00 uur'],
    ['2026', null, 'za 7 feb', 'vr 3 apr', 'za 5 dec ', 'za 2 jan', 'za 6 feb'],
    [],
    ['Jan ', 'Voorbeeld', 'x', null, null, null, null],
    ['Anna', 'van der Proef', null, 'x ', null, 'X', null],
    [null, null, null, null, null, null, null],
    ['Piet', 'Testman', null, null, null, null, 'x'],
  ];

  it('geeft per x een regel, met het rijnummer van het bestand', () => {
    const uit = leesSchema(rijen, NU);
    expect(isSchemaFout(uit)).toBe(false);
    if (isSchemaFout(uit)) return;
    expect(uit.regels).toEqual([
      { regel: 4, datum: '2026-02-07', voornaam: 'Jan', achternaam: 'Voorbeeld' },
      { regel: 5, datum: '2026-04-03', voornaam: 'Anna', achternaam: 'van der Proef' },
      { regel: 5, datum: '2027-01-02', voornaam: 'Anna', achternaam: 'van der Proef' },
      { regel: 7, datum: '2027-02-06', voornaam: 'Piet', achternaam: 'Testman' },
    ]);
  });

  it('telt een nieuw jaar zodra de maanden teruglopen', () => {
    const uit = leesSchema(rijen, NU);
    if (isSchemaFout(uit)) throw new Error('verwacht een uitkomst');
    expect(uit.datums).toEqual(['2026-02-07', '2026-04-03', '2026-12-05', '2027-01-02', '2027-02-06']);
  });

  it('neemt het jaar van vandaag als A2 geen jaar heeft', () => {
    const uit = leesSchema([[], ['', null, 'za 5 dec'], [], ['A', 'B', 'x']], NU);
    if (isSchemaFout(uit)) throw new Error('verwacht een uitkomst');
    expect(uit.regels[0]?.datum).toBe('2026-12-05');
  });

  it('meldt wat ontbreekt', () => {
    expect(leesSchema([[], ['2026', null, 'geen datum']], NU)).toEqual({ code: 'geen_datums' });
    expect(leesSchema([[], ['2026', null, 'za 7 feb'], [], ['A', 'B', null]], NU)).toEqual({
      code: 'geen_regels',
    });
    expect(vertaalSchemafout({ code: 'geen_datums' })).toContain('tweede rij');
  });
});

describe('de uitkomst van de controle', () => {
  it('telt per status en noemt de nieuwe helpers één keer', () => {
    const c = leesSchemaControle({
      regels: [
        { regel: 4, status: 'toevoegen', datum: '2026-12-05', voornaam: 'A', achternaam: 'B' },
        { regel: 5, status: 'nieuwe_helper', datum: '2026-12-05', voornaam: 'C', achternaam: 'D' },
        { regel: 5, status: 'nieuwe_helper', datum: '2027-01-02', voornaam: 'C', achternaam: 'D' },
        { regel: 6, status: 'verleden', datum: '2026-01-01', voornaam: 'E', achternaam: 'F' },
        { regel: 7, status: 'fout', datum: null, voornaam: '', achternaam: 'G' },
      ],
    });
    expect(c).toMatchObject({ toevoegen: 3, overgeslagen: 1, fouten: 1, nieuweHelpers: ['C D'] });
  });

  it('wijst een antwoord af dat niet de verwachte vorm heeft', () => {
    expect(leesSchemaControle(null)).toBeNull();
    expect(leesSchemaControle({ regels: [{ regel: 1, status: 'onbekend' }] })).toBeNull();
  });

  it('schrijft een datum in woorden', () => {
    expect(schemaDatumTekst('2026-12-05')).toBe('za 5 december');
  });
});

describe('leesAanvullen', () => {
  it('leest het voorstel van de database', () => {
    expect(
      leesAanvullen({
        proef: true,
        aantal: 1,
        zonder_lid: 2,
        gegevens: 3,
        regels: [{ datum: '2027-01-02', activiteit_id: 'a1', naam: 'Anouk Vermeulen' }],
      }),
    ).toEqual({
      aantal: 1,
      zonderLid: 2,
      gegevens: 3,
      regels: [{ datum: '2027-01-02', activiteitId: 'a1', naam: 'Anouk Vermeulen' }],
    });
  });

  it('geeft null bij een antwoord dat niet klopt', () => {
    expect(leesAanvullen(null)).toBeNull();
    expect(leesAanvullen({ aantal: 1, zonder_lid: 0, gegevens: 0, regels: [{ datum: 1 }] })).toBeNull();
    expect(leesAanvullen({ aantal: 'een', zonder_lid: 0, gegevens: 0, regels: [] })).toBeNull();
  });
});

describe('leesStandaard', () => {
  it('leest de starttijd en locatie uit de kop van het rooster', () => {
    const kop = ['', '', '', 'Ophalen Oud papier Aanvang 9.00 uur bij Kesselke (Van der Linden)'];
    expect(leesStandaard([kop, ['2026']])).toEqual({
      starttijd: '09:00',
      locatie: 'Kesselke (Van der Linden)',
    });
  });

  it('geeft niets terug als er geen aanvang in de kop staat', () => {
    expect(leesStandaard([['Oud papier'], ['2026']])).toEqual({ starttijd: null, locatie: null });
  });

  it('laat een tijd die niet bestaat vallen', () => {
    expect(leesStandaard([['Aanvang 25.00 uur bij Kesselke']]).starttijd).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';

import {
  leesInvoer,
  verschilActiviteit,
  verschilLid,
  wegVanPagina,
  weggooiVraag,
  zelfdeInvoer,
  type ActiviteitNamen,
  type Invoer,
} from './nietopgeslagen';

const L = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const namen: ActiviteitNamen = {
  plekken: [
    { id: 'p1', rol: 'tapper', bezetter: 'Truus' },
    { id: 'p2', rol: 'tapper', bezetter: null },
  ],
  eindverantwoordelijke: { slotId: 'ev', naam: 'Ger' },
  leden: { [L(1)]: 'Truus', [L(2)]: 'Piet', [L(3)]: 'Ger', [L(4)]: 'Karin' },
  groepen: { g1: 'Raad van Elf', g2: 'Bestuur' },
};
const bak = (...plekken: [string | null, string | null][]) => [
  JSON.stringify({
    actief: true,
    plekken: plekken.map(([slot, wie]) => ({
      ...(slot ? { slot_id: slot } : {}),
      label: 'raadslid',
      bezetter_id: wie,
      verwachte_bezetter: null,
    })),
  }),
];
const begin: Invoer = {
  naam: ['Bonte Avond'],
  datum: ['2027-01-22'],
  verzameltijd: ['18:30'],
  bus_vertrektijd: [''],
  notitie: ['Zaal open'],
  afmeld_deadline: [''],
  plek_p1: [L(1)],
  plek_p2: [''],
  plek_ev: [L(3)],
  bak: bak([L(8), L(1)], [L(9), null]),
};
const teksten = (anders: Invoer) => verschilActiviteit(begin, { ...begin, ...anders }, namen).teksten;

describe('leesInvoer', () => {
  it('houdt waarden met dezelfde naam bij elkaar en laat velden van Next weg', () => {
    const f = new FormData();
    f.append('groep', 'a');
    f.append('groep', 'b');
    f.append('$ACTION_ID_x', '');
    expect(leesInvoer(f)).toEqual({ groep: ['a', 'b'] });
  });
});

describe('zelfdeInvoer', () => {
  it('ziet elk verschil: een waarde, een veld erbij of eraf, een extra keuze', () => {
    expect(zelfdeInvoer(begin, { ...begin })).toBe(true);
    expect(zelfdeInvoer(begin, { ...begin, naam: ['Optocht'] })).toBe(false);
    expect(zelfdeInvoer(begin, { ...begin, extern: ['on'] })).toBe(false);
    expect(zelfdeInvoer({ groep: ['a'] }, {})).toBe(false);
    expect(zelfdeInvoer({ groep: ['a'] }, { groep: ['a', 'b'] })).toBe(false);
  });
});

describe('verschilActiviteit', () => {
  it('ziet niets als er niets anders is, ook niet bij een spatie erachter', () => {
    expect(verschilActiviteit(begin, { ...begin, naam: ['Bonte Avond '] }, namen)).toEqual({
      teksten: [],
      velden: [],
    });
  });

  it('noemt oud en nieuw bij een veld, met "leeg" als er niets stond', () => {
    const uit = verschilActiviteit(
      begin,
      {
        ...begin,
        datum: ['2027-01-23'],
        verzameltijd: ['18:00'],
        bus_vertrektijd: ['18:45'],
        afmeld_deadline: ['2027-01-20T20:00'],
      },
      namen,
    );
    expect(uit.teksten).toEqual([
      'Datum 22 jan → 23 jan',
      'Verzameltijd 18:30 → 18:00',
      'Busvertrek leeg → 18:45',
      'Afmeld-deadline Raad van Elf leeg → 20 jan 20:00',
    ]);
    expect(uit.velden).toEqual(['datum', 'verzameltijd', 'bus_vertrektijd', 'afmeld_deadline']);
  });

  it('noemt groepen, vinkjes en de notitie', () => {
    expect(teksten({ groep: ['g1', 'g2'], extern: ['ja'], notitie: ['Anders'] })).toEqual([
      'Externe bijeenkomst aangezet',
      'Voor wie: Iedereen → Bestuur, Raad van Elf',
      'Belangrijk om te weten gewijzigd',
    ]);
  });

  it('noemt wat er met de plekken gebeurt', () => {
    expect(teksten({ plek_p1: ['__leeg'] })).toEqual(['Truus eraf gehaald (Tapper)']);
    expect(teksten({ plek_p1: ['__weg'] })).toEqual(['Truus eraf gehaald, met de plek (Tapper)']);
    expect(teksten({ plek_p1: [L(2)] })).toEqual(['Truus vervangen door Piet (Tapper)']);
    expect(teksten({ plek_p2: [L(2)] })).toEqual(['Piet ingedeeld als tapper']);
    expect(teksten({ plek_p2: ['__helper'], helper_naam__plek_p2: ['Kees'] })).toEqual([
      'Kees ingedeeld als tapper',
    ]);
    expect(teksten({ plek_weghalen: ['p2'] })).toEqual(['Lege tapper-plek weggehaald']);
    expect(teksten({ plek_toevoegen: ['bob:n1'], plek_nieuw_n1: [L(2)] })).toEqual(['BOB-plek erbij: Piet']);
    expect(teksten({ plek_ev: [L(4)] })).toEqual(['Ger vervangen door Karin (Eindverantwoordelijke)']);
  });

  it('noemt wat er met de bak gebeurt', () => {
    expect(teksten({ bak: ['{"actief":false}'] })).toEqual(['Bak uitgezet']);
    expect(teksten({ bak: bak([L(8), L(4)], [L(9), L(2)]) })).toEqual([
      'Truus in de bak vervangen door Karin',
      'Piet in de bak gezet',
    ]);
    expect(teksten({ bak: bak([L(8), null], [null, null]) })).toEqual([
      'Truus uit de bak gehaald',
      'Lege plek in de bak weggehaald',
      'Plek in de bak erbij',
    ]);
  });

  it('telt bij een activiteit die is geweest alleen de plekken: de andere velden zijn er niet', () => {
    const geweest = { plek_p1: [L(1)], plek_p2: [''], plek_ev: [L(3)] };
    expect(verschilActiviteit(geweest, geweest, namen).teksten).toEqual([]);
    expect(verschilActiviteit(geweest, { ...geweest, plek_p2: [L(2)] }, namen).teksten).toHaveLength(1);
  });
});

describe('verschilLid', () => {
  const lid = { telefoon: '06 12 34 56 78', groepen: ['a', 'b'], aanmerkingen: ['bob'] };
  const lidNamen = {
    groepen: { a: 'Bestuur', b: 'Raad van Elf', c: 'Overig' },
    aanmerkingen: { bob: 'Mag BOB zijn' },
  };

  it('telt niets als er niets is gewijzigd, ook niet bij spaties om het nummer', () => {
    expect(verschilLid(lid, { ...lid, telefoon: ' 06 12 34 56 78 ' }, lidNamen)).toEqual([]);
  });

  it('noemt het nummer, elke groep en elke bijzondere rol apart', () => {
    expect(verschilLid(lid, { telefoon: '', groepen: ['a', 'c'], aanmerkingen: [] }, lidNamen)).toEqual([
      'Telefoonnummer 06 12 34 56 78 → leeg',
      'Groep Overig erbij',
      'Groep Raad van Elf eraf',
      '“Mag BOB zijn” uitgezet',
    ]);
  });
});

describe('weggaan', () => {
  it('stelt de vraag in enkelvoud, meervoud of voor een nieuwe activiteit', () => {
    expect(weggooiVraag(1, false)).toBe('1 wijziging weggooien?');
    expect(weggooiVraag(4, false)).toBe('4 wijzigingen weggooien?');
    expect(weggooiVraag(4, true)).toBe('Nieuwe activiteit weggooien?');
  });

  it('ziet welke link de pagina verlaat', () => {
    const hier = 'https://app.test/beheer/activiteiten/1';
    expect(wegVanPagina('/beheer?x=1#y', hier)).toBe('/beheer?x=1#y');
    expect(wegVanPagina('#inhoud', hier)).toBeNull();
    expect(wegVanPagina('tel:0612345678', hier)).toBeNull();
    expect(wegVanPagina('https://elders.test/', hier)).toBeNull();
  });
});

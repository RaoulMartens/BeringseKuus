import { describe, expect, it } from 'vitest';

import { isDoel, kiesTerug, leesSpoor, werkSpoorBij, type Bezoek } from './terugspoor';

const ID = '00000000-0000-4000-8000-000000000001';
const bezoek = (url: string, titel = 'Titel'): Bezoek => ({ url, pad: url.split('?')[0]!, titel });
const VAST = { href: '/beheer', tekst: 'Terug naar activiteiten' };

describe('werkSpoorBij', () => {
  it('zet een nieuwe pagina erbij', () => {
    expect(werkSpoorBij([bezoek('/beheer')], bezoek('/beheer/wijzigingen')).map((b) => b.url)).toEqual([
      '/beheer',
      '/beheer/wijzigingen',
    ]);
  });

  it('naar de vorige pagina gaan is teruggaan: de huidige gaat eraf, zodat Terug nooit heen en weer loopt', () => {
    const spoor = [bezoek('/beheer'), bezoek('/beheer/wijzigingen'), bezoek(`/beheer/activiteiten/${ID}`)];
    expect(werkSpoorBij(spoor, bezoek('/beheer/wijzigingen?soort=afmeldingen')).map((b) => b.url)).toEqual([
      '/beheer',
      '/beheer/wijzigingen?soort=afmeldingen',
    ]);
  });

  it('een ander filter op dezelfde pagina vervangt de bovenste', () => {
    const spoor = [bezoek('/beheer'), bezoek('/beheer/wijzigingen')];
    expect(werkSpoorBij(spoor, bezoek('/beheer/wijzigingen?soort=leden')).map((b) => b.url)).toEqual([
      '/beheer',
      '/beheer/wijzigingen?soort=leden',
    ]);
  });

  it('dezelfde pagina twee keer (opnieuw tekenen) verandert niets', () => {
    const spoor = [bezoek('/beheer'), bezoek('/beheer/verdeling')];
    expect(werkSpoorBij(spoor, bezoek('/beheer/verdeling'))).toEqual(spoor);
  });

  it('houdt hooguit 20 pagina’s', () => {
    let spoor: Bezoek[] = [];
    for (let i = 0; i < 30; i++)
      spoor = werkSpoorBij(spoor, bezoek(i % 2 ? '/beheer' : `/beheer/leden/${ID.slice(0, -2)}${10 + i}`));
    expect(spoor.length).toBeLessThanOrEqual(20);
  });
});

describe('kiesTerug', () => {
  it('zonder vorige pagina: de vaste link', () => {
    expect(kiesTerug([bezoek(`/beheer/activiteiten/${ID}`)], VAST)).toEqual(VAST);
  });

  it('naar de vorige pagina, met haar filter en haar titel', () => {
    const spoor = [
      bezoek('/beheer/wijzigingen?soort=afmeldingen', 'Wijzigingen'),
      bezoek(`/beheer/activiteiten/${ID}`),
    ];
    expect(kiesTerug(spoor, VAST)).toEqual({
      href: '/beheer/wijzigingen?soort=afmeldingen',
      tekst: 'Terug naar Wijzigingen',
    });
  });

  it('is de vorige pagina de vaste, dan de vaste woorden met het filter van toen', () => {
    const spoor = [bezoek('/beheer?filter=concepten', 'Beheer'), bezoek(`/beheer/activiteiten/${ID}`)];
    expect(kiesTerug(spoor, VAST)).toEqual({
      href: '/beheer?filter=concepten',
      tekst: 'Terug naar activiteiten',
    });
  });

  it('vaste pagina’s krijgen hun gewone naam, niet hun titel', () => {
    const spoor = [bezoek('/', 'Alaaf, Mark'), bezoek(`/programma/${ID}`)];
    expect(kiesTerug(spoor, { href: '/programma', tekst: 'Terug naar het programma' })).toEqual({
      href: '/',
      tekst: 'Terug naar start',
    });
  });

  it('een stap op dezelfde pagina gaat terug naar die pagina zelf', () => {
    const vast = { href: '/agenda', tekst: 'Terug naar agenda' };
    expect(kiesTerug([bezoek('/'), bezoek('/agenda?stap=gekopieerd')], vast)).toEqual(vast);
  });

  it('een stap in een handeling is geen doel: dan de vaste link', () => {
    const spoor = [
      bezoek(`/beheer/activiteiten/${ID}/publiceren`, 'Publiceren?'),
      bezoek(`/beheer/activiteiten/${ID}`),
    ];
    expect(kiesTerug(spoor, VAST)).toEqual(VAST);
  });
});

describe('isDoel', () => {
  it('kent overzichten en de pagina van een activiteit of lid, geen stappen', () => {
    expect(isDoel('/beheer/verdeling')).toBe(true);
    expect(isDoel(`/beheer/leden/${ID}`)).toBe(true);
    expect(isDoel(`/beheer/activiteiten/${ID}/afmeldingen`)).toBe(true);
    expect(isDoel(`/beheer/activiteiten/${ID}/verwijderen`)).toBe(false);
    expect(isDoel(`/afmelden/${ID}`)).toBe(false);
    expect(isDoel('/beheer/leden/nieuw')).toBe(false);
  });
});

describe('leesSpoor', () => {
  it('leest wat klopt en laat de rest weg', () => {
    expect(leesSpoor(null)).toEqual([]);
    expect(leesSpoor('geen json')).toEqual([]);
    expect(leesSpoor('{"url":"/"}')).toEqual([]);
    expect(
      leesSpoor(
        JSON.stringify([
          bezoek('/beheer'),
          { url: 'https://elders.nl', pad: '/', titel: 'x' },
          { url: '//elders.nl', pad: '//elders.nl', titel: 'x' },
          { url: '/beheer', pad: '/', titel: 'x' },
          { url: '/' },
        ]),
      ),
    ).toEqual([bezoek('/beheer')]);
  });
});

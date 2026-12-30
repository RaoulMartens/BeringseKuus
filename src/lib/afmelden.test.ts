import { describe, expect, it } from 'vitest';

import {
  deadlineTekst,
  deadlineVoorbij,
  geldendeDeadline,
  leesOndergrensQuery,
  maakAanbod,
  momentTekst,
  ondergrensQuery,
  ondergrensUitDetail,
  ONDERGRENS_TEKST,
  vertaalAfmeldfout,
  vertaalIntrekfout,
} from './afmelden';

const TOEKOMST = { status: 'gepubliceerd', eindigtOm: '2099-01-02T00:00:00Z' };
const NU = new Date('2027-01-21T12:00:00Z');
const NIETS = { afmelden: false, overdragen: false, intrekken: false, hulp: null };

describe('maakAanbod', () => {
  it('een plek in de bak is een beheerrol: geen afmelden, wel het nummer van de eindverantwoordelijke (R23)', () => {
    const aanbod = maakAanbod(TOEKOMST, NU, false, ['bak'], {
      naam: 'Ger Hermans',
      telefoon: '06 12 34 56 78',
    });
    expect(aanbod.afmelden).toBe(false);
    expect(aanbod.overdragen).toBe(false);
    expect(aanbod.hulp).toContain('Ger Hermans');
    expect(aanbod.hulp).toContain('06 12 34 56 78');
  });

  it('biedt afmelden aan voor wie zonder dienst op aanwezig staat', () => {
    expect(maakAanbod(TOEKOMST, NU, false, [])).toEqual({ ...NIETS, afmelden: true });
  });

  it('biedt intrekken aan voor wie is afgemeld, ook als hij eerst een dienst had', () => {
    expect(maakAanbod(TOEKOMST, NU, true, [])).toEqual({ ...NIETS, intrekken: true });
  });

  it('biedt niets aan voor een activiteit die is geweest, geannuleerd of nog geen activiteit is (R15, R9)', () => {
    const geweest = { status: 'gepubliceerd', eindigtOm: '2027-01-21T11:59:59Z' };
    expect(maakAanbod(geweest, NU, false, [])).toEqual(NIETS);
    expect(maakAanbod(geweest, NU, true, [])).toEqual(NIETS);
    expect(maakAanbod(geweest, NU, false, ['werker'])).toEqual(NIETS);
    expect(maakAanbod({ ...TOEKOMST, status: 'geannuleerd' }, NU, true, [])).toEqual(NIETS);
    expect(maakAanbod({ ...TOEKOMST, status: 'concept' }, NU, false, [])).toEqual(NIETS);
  });

  it('houdt een activiteit die precies nu eindigt voor voorbij (R16)', () => {
    expect(maakAanbod({ status: 'gepubliceerd', eindigtOm: NU.toISOString() }, NU, false, []).afmelden).toBe(
      false,
    );
  });

  it('biedt geen afmelden aan voor BOB of eindverantwoordelijke, maar zegt wie het wel kan (R4)', () => {
    for (const rol of ['bob', 'eindverantwoordelijke']) {
      const aanbod = maakAanbod(TOEKOMST, NU, false, [rol]);
      expect(aanbod.afmelden).toBe(false);
      expect(aanbod.overdragen).toBe(false);
      expect(aanbod.hulp).toContain('alleen het bestuur');
    }
  });

  it('biedt met een ruilbare dienst afmelden (eerst overdragen, R7) en alleen overdragen aan', () => {
    for (const rol of ['werker', 'drankhaler', 'fotograaf']) {
      expect(maakAanbod(TOEKOMST, NU, false, [rol])).toEqual({ ...NIETS, afmelden: true, overdragen: true });
    }
  });

  it('een eindverantwoordelijke met bonnenkassa kan die dienst overdragen maar zich niet afmelden', () => {
    const aanbod = maakAanbod(TOEKOMST, NU, false, ['eindverantwoordelijke', 'bonnenkassa']);
    expect(aanbod.afmelden).toBe(false);
    expect(aanbod.overdragen).toBe(true);
    expect(aanbod.hulp).toContain('Deze rol wijzigt alleen het bestuur');
  });
});

describe('momentTekst en deadlineTekst', () => {
  it('schrijft een moment in de tijd van Nederland', () => {
    // Winter: 13:32 UTC is 14:32 in Nederland.
    expect(momentTekst('2027-01-21T13:32:00Z')).toBe('21 januari, 14:32');
    // Zomer: 12:05 UTC is 14:05.
    expect(momentTekst('2027-07-01T12:05:00Z')).toBe('1 juli, 14:05');
  });

  const moment = '2027-01-22T11:00:00Z';
  const erna = new Date('2027-01-22T11:00:01Z');

  it('zegt een raadslid wat de deadline betekent; op het moment zelf nog vrij (R8)', () => {
    const vrij = 'Vrij tot 22 januari, 12:00. Daarna alleen als er genoeg mensen overblijven.';
    expect(deadlineTekst({ soort: 'raad', moment }, new Date('2027-01-21T12:00:00Z'))).toBe(vrij);
    expect(deadlineTekst({ soort: 'raad', moment }, new Date(moment))).toBe(vrij);
    expect(deadlineTekst({ soort: 'raad', moment }, erna)).toBe(
      'De deadline van 22 januari, 12:00 is voorbij. Je kunt je nog afmelden zolang er genoeg mensen overblijven.',
    );
  });

  it('zegt de aanhang dat het na de deadline niet meer zelf kan', () => {
    expect(deadlineTekst({ soort: 'aanhang', moment }, new Date(moment))).toBe(
      'Vrij tot 22 januari, 12:00. Daarna kun je je niet meer zelf afmelden.',
    );
    expect(deadlineTekst({ soort: 'aanhang', moment }, erna)).toContain('neem dan contact op');
  });
});

describe('geldendeDeadline', () => {
  const activiteit = {
    afmeldDeadline: '2027-01-22T11:00:00Z',
    minAanwezigen: 13,
    raadInDoelgroep: true,
    afmeldDeadlineAanhang: '2027-01-20T11:00:00Z',
  };
  const raad = { inRaad: true, inAanhang: false };
  const aanhang = { inRaad: false, inAanhang: true };

  it('geeft de Raad de gewone deadline en de aanhang de eigen deadline', () => {
    expect(geldendeDeadline(raad, activiteit)).toEqual({ soort: 'raad', moment: activiteit.afmeldDeadline });
    expect(geldendeDeadline(aanhang, activiteit)).toEqual({
      soort: 'aanhang',
      moment: activiteit.afmeldDeadlineAanhang,
    });
  });

  it('volgt voor wie in beide zit de regels van de Raad', () => {
    expect(geldendeDeadline({ inRaad: true, inAanhang: true }, activiteit)?.soort).toBe('raad');
  });

  it('geeft niets als er voor dit lid niets te blokkeren valt', () => {
    expect(geldendeDeadline({ inRaad: false, inAanhang: false }, activiteit)).toBeNull();
    expect(geldendeDeadline(raad, { ...activiteit, minAanwezigen: null })).toBeNull();
    expect(geldendeDeadline(raad, { ...activiteit, raadInDoelgroep: false })).toBeNull();
    expect(geldendeDeadline(raad, { ...activiteit, afmeldDeadline: null })).toBeNull();
    expect(geldendeDeadline(aanhang, { ...activiteit, afmeldDeadlineAanhang: null })).toBeNull();
  });
});

describe('ondergrens', () => {
  it('leest de cijfers uit de detail van de database', () => {
    expect(ondergrensUitDetail('{"min": 13, "aanwezigen_na": 12, "aanwezigen_nu": 13}')).toEqual({
      min: 13,
      nu: 13,
      na: 12,
    });
  });

  it('geeft niets als de detail kapot is of iets anders bevat', () => {
    expect(ondergrensUitDetail('geen json')).toBeNull();
    expect(ondergrensUitDetail(undefined)).toBeNull();
    expect(ondergrensUitDetail('{"min": "13", "aanwezigen_na": 12, "aanwezigen_nu": 13}')).toBeNull();
    expect(ondergrensUitDetail('{"min": -1, "aanwezigen_na": 12, "aanwezigen_nu": 13}')).toBeNull();
    expect(ondergrensUitDetail('{"min": 1.5, "aanwezigen_na": 12, "aanwezigen_nu": 13}')).toBeNull();
    expect(ondergrensUitDetail('null')).toBeNull();
  });

  it('zet de cijfers in het adres en leest ze weer terug, en weigert wat er niet uitziet als een aantal', () => {
    expect(ondergrensQuery({ min: 13, nu: 13, na: 12 })).toBe('min=13&nu=13');
    expect(leesOndergrensQuery({ min: '13', nu: '13' })).toEqual({ min: 13, nu: 13 });
    expect(leesOndergrensQuery({ min: '13' })).toBeNull();
    expect(leesOndergrensQuery({ min: 'x', nu: '1' })).toBeNull();
    expect(leesOndergrensQuery({ min: '-1', nu: '1' })).toBeNull();
    expect(leesOndergrensQuery({ min: ['1', '2'], nu: '1' })).toBeNull();
    expect(leesOndergrensQuery({ min: '123456', nu: '1' })).toBeNull();
  });

  it('heeft de tekst van het ontwerp', () => {
    expect(ONDERGRENS_TEKST).toBe(
      'Meld je bij de eindverantwoordelijke, afmelden gaat nu niet i.v.m. laag aantal aanwezigen.',
    );
  });
});

describe('vertaalAfmeldfout', () => {
  it('stuurt een sessie zonder lid naar het inloggen', () => {
    expect(vertaalAfmeldfout('geen_lid', '{}')).toEqual({ soort: 'inloggen' });
  });

  it('behandelt dubbel afmelden als gelukt: het staat al zo', () => {
    expect(vertaalAfmeldfout('al_afgemeld', '{}')).toEqual({ soort: 'afgemeld' });
  });

  it('geeft bij de ondergrens de cijfers door', () => {
    expect(
      vertaalAfmeldfout('onder_ondergrens', '{"min": 13, "aanwezigen_na": 12, "aanwezigen_nu": 13}'),
    ).toEqual({ soort: 'ondergrens', ondergrens: { min: 13, nu: 13, na: 12 } });
    expect(vertaalAfmeldfout('onder_ondergrens', 'kapot')).toEqual({ soort: 'ondergrens', ondergrens: null });
  });

  it('noemt de reden als de activiteit niet meer open is', () => {
    expect(vertaalAfmeldfout('activiteit_niet_open', '{"reden": "afgelopen"}')).toMatchObject({
      soort: 'melding',
      tekst: expect.stringContaining('al geweest') as unknown,
    });
    expect(vertaalAfmeldfout('activiteit_niet_open', '{"reden": "geannuleerd"}')).toMatchObject({
      tekst: expect.stringContaining('geannuleerd') as unknown,
    });
    // Een onbekende of verborgen activiteit: geen reden.
    expect(vertaalAfmeldfout('activiteit_niet_open', '{}')).toMatchObject({
      tekst: expect.stringContaining('niet meer open') as unknown,
    });
  });

  it('legt uit wat een lid met een dienst of beheerrol moet doen', () => {
    expect(vertaalAfmeldfout('heeft_adminrol', '{}')).toMatchObject({ soort: 'melding' });
    expect(vertaalAfmeldfout('heeft_ruilbare_rol', '{}')).toEqual({ soort: 'eerst-ruilen' });
  });

  it('geeft bij iets onverwachts een algemene melding zonder de code te noemen', () => {
    const uitkomst = vertaalAfmeldfout('iets_nieuws', '{}');
    expect(uitkomst).toMatchObject({ soort: 'melding' });
    expect(JSON.stringify(uitkomst)).not.toContain('iets_nieuws');
  });
});

describe('vertaalIntrekfout', () => {
  it('behandelt dubbel intrekken als gelukt', () => {
    expect(vertaalIntrekfout('niet_afgemeld', '{}')).toEqual({ soort: 'aanwezig' });
  });

  it('zegt dat een afgelopen activiteit niet meer kan', () => {
    expect(vertaalIntrekfout('activiteit_voorbij', '{}')).toMatchObject({
      tekst: expect.stringContaining('al geweest') as unknown,
    });
  });

  it('stuurt een sessie zonder lid naar het inloggen en vangt de rest algemeen af', () => {
    expect(vertaalIntrekfout('geen_lid', '{}')).toEqual({ soort: 'inloggen' });
    expect(vertaalIntrekfout('activiteit_niet_open', '{"reden": "geannuleerd"}')).toMatchObject({
      tekst: expect.stringContaining('geannuleerd') as unknown,
    });
    expect(vertaalIntrekfout('raar', '{}')).toMatchObject({ soort: 'melding' });
  });
});

describe('deadlineVoorbij', () => {
  const deadline = '2027-01-22T11:00:00Z';

  it('is er pas strikt na het deadline-moment, en nooit zonder deadline (R8)', () => {
    expect(deadlineVoorbij(deadline, new Date('2027-01-22T10:59:59Z'))).toBe(false);
    expect(deadlineVoorbij(deadline, new Date(deadline))).toBe(false);
    expect(deadlineVoorbij(deadline, new Date('2027-01-22T11:00:01Z'))).toBe(true);
    expect(deadlineVoorbij(null, new Date('2099-01-01T00:00:00Z'))).toBe(false);
  });
});

describe('maakAanbod bij een rol die alleen het bestuur wijzigt', () => {
  const contact = { naam: 'Ger Hermans', telefoon: '06 12 34 56 78' };

  it('verwijst een BOB naar de eindverantwoordelijke met naam en nummer', () => {
    const hulp = maakAanbod(TOEKOMST, NU, false, ['bob'], contact).hulp;
    expect(hulp).toContain('bel dan Ger Hermans, de eindverantwoordelijke: 06 12 34 56 78.');
  });

  it('noemt zonder nummer alleen de naam, en zonder contact de rol', () => {
    expect(maakAanbod(TOEKOMST, NU, false, ['bob'], { naam: 'Ger Hermans', telefoon: null }).hulp).toContain(
      'bel dan Ger Hermans, de eindverantwoordelijke.',
    );
    expect(maakAanbod(TOEKOMST, NU, false, ['bob'], null).hulp).toContain('met de eindverantwoordelijke.');
  });

  it('verwijst de eindverantwoordelijke zelf naar het bestuur, niet naar zichzelf', () => {
    const hulp = maakAanbod(TOEKOMST, NU, false, ['eindverantwoordelijke'], contact).hulp;
    expect(hulp).toContain('contact op met het bestuur');
    expect(hulp).not.toContain('Ger Hermans');
  });
});

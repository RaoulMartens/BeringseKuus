import { describe, expect, it } from 'vitest';

import {
  leesAanwezigheid,
  momentenVoor,
  persoonNaam,
  telAangevinkt,
  telTekst,
  vertaalAanwezigheidsfout,
} from './aanwezigheid';

const ID = '11111111-1111-4111-8111-111111111111';

describe('momentenVoor', () => {
  it('geeft met een bus twee momenten en zonder één', () => {
    expect(momentenVoor('17:30')).toEqual(['heen', 'terug']);
    expect(momentenVoor(null)).toEqual(['aanwezig']);
  });
});

describe('leesAanwezigheid', () => {
  it('leest de regels, met de rol in woorden, en laat wat niet klopt weg', () => {
    const uit = leesAanwezigheid([
      {
        lid_id: ID,
        voornaam: 'Truus',
        achternaam: 'Janssen',
        extern: false,
        rol: 'tapper, oud_papier_ophalen',
        heen: true,
        terug: false,
        aanwezig: false,
      },
      {
        lid_id: ID,
        voornaam: 'Piet',
        achternaam: 'Buiten',
        extern: true,
        rol: null,
        heen: false,
        terug: false,
        aanwezig: false,
      },
      { onzin: true },
    ]);
    expect(uit).toHaveLength(2);
    expect(uit[0]?.rol).toBe('Tapper, Oud papier ophalen');
    expect(uit[0]?.aangevinkt).toEqual({ heen: true, terug: false, aanwezig: false });
    expect(uit[1]?.rol).toBe('');
    expect(leesAanwezigheid(null)).toEqual([]);
  });

  it('telt per moment', () => {
    const personen = leesAanwezigheid([
      {
        lid_id: ID,
        voornaam: 'A',
        achternaam: 'B',
        extern: false,
        rol: null,
        heen: true,
        terug: false,
        aanwezig: false,
      },
      {
        lid_id: ID,
        voornaam: 'C',
        achternaam: 'D',
        extern: false,
        rol: null,
        heen: true,
        terug: true,
        aanwezig: false,
      },
    ]);
    expect(telAangevinkt(personen, 'heen')).toBe(2);
    expect(telAangevinkt(personen, 'terug')).toBe(1);
    expect(telTekst(2, 27)).toBe('2 van 27 aangevinkt');
    expect(persoonNaam({ voornaam: 'Truus', achternaam: 'Janssen' })).toBe('Truus Janssen');
  });

  it('zegt de foutcodes in woorden', () => {
    expect(vertaalAanwezigheidsfout('geen_admin')).toContain('Log opnieuw in');
    expect(vertaalAanwezigheidsfout('x')).toContain('niet gelukt');
  });
});

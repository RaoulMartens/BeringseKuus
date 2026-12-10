import { describe, expect, it } from 'vitest';

import { leesAfmeldingen, telAfgemeld, vertaalAfmeldingsfout } from './afmeldingenbeheer';

describe('afmeldingen bijwerken (bestuur)', () => {
  const rijen = [
    {
      lid_id: '00000000-0000-4000-8000-000000000001',
      voornaam: 'Truus',
      achternaam: 'Test',
      afgemeld: true,
      plek: null,
    },
    {
      lid_id: '00000000-0000-4000-8000-000000000002',
      voornaam: 'Piet',
      achternaam: 'Test',
      afgemeld: false,
      plek: 'tapper',
    },
    { lid_id: 'geen-uuid', voornaam: 'Fout', achternaam: 'Rij', afgemeld: false, plek: null },
  ];

  it('leest de lijst, met de plek als leesbare tekst; een regel die niet klopt valt weg', () => {
    const leden = leesAfmeldingen(rijen);
    expect(leden).toHaveLength(2);
    expect(leden[0]).toMatchObject({ voornaam: 'Truus', afgemeld: true, plek: '' });
    expect(leden[1]?.plek).toBe('Tapper');
    expect(telAfgemeld(leden)).toBe(1);
    expect(leesAfmeldingen('onzin')).toEqual([]);
  });

  it('zegt in woorden waarom het niet lukt', () => {
    expect(vertaalAfmeldingsfout('heeft_plek')).toContain('Haal hem eerst van zijn plek');
    expect(vertaalAfmeldingsfout('iets anders')).toContain('niet gelukt');
  });
});

import { describe, expect, it } from 'vitest';

import {
  leesAantalDagen,
  leesFormulier,
  maakReeksRegels,
  MAX_DAGEN,
  verschuifDatum,
  type ActiviteitVelden,
  type Wijziging,
} from './activiteitformulier';

function formulier(velden: Record<string, string | string[]>): FormData {
  const uit = new FormData();
  for (const [sleutel, waarde] of Object.entries(velden)) {
    for (const deel of Array.isArray(waarde) ? waarde : [waarde]) uit.append(sleutel, deel);
  }
  return uit;
}

const VELDEN: ActiviteitVelden = {
  naam: 'Donateurskaarten',
  datum: '2027-02-26',
  verzameltijd: null,
  starttijd: '18:00',
  eindtijd: '21:00',
  locatie: 'De Kuus',
  bus_vertrektijd: null,
  bus_locatie: null,
  notitie: 'Neem een pen mee',
  afmeld_deadline: '2027-02-24T20:00',
  afmeld_deadline_aanhang: null,
  min_aanwezigen: 4,
  groepen: ['g1'],
  extern: false,
  geen_vaste_tijd: false,
};

describe('leesAantalDagen', () => {
  it('leest een heel getal; leeg is één dag', () => {
    expect(leesAantalDagen(formulier({}))).toEqual({ ok: true, aantal: 1 });
    expect(leesAantalDagen(formulier({ aantal_dagen: ' ' }))).toEqual({ ok: true, aantal: 1 });
    expect(leesAantalDagen(formulier({ aantal_dagen: '3' }))).toEqual({ ok: true, aantal: 3 });
    expect(leesAantalDagen(formulier({ aantal_dagen: String(MAX_DAGEN) }))).toEqual({
      ok: true,
      aantal: MAX_DAGEN,
    });
  });

  it('weigert wat geen aantal is, nul en te veel', () => {
    for (const ruw of ['0', '-1', '2,5', 'veel', String(MAX_DAGEN + 1), '1000']) {
      expect(leesAantalDagen(formulier({ aantal_dagen: ruw })).ok, ruw).toBe(false);
    }
  });
});

describe('verschuifDatum', () => {
  it('schuift over de maand, het jaar en een schrikkeldag heen', () => {
    expect(verschuifDatum('2027-02-26', 1)).toBe('2027-02-27');
    expect(verschuifDatum('2027-02-28', 1)).toBe('2027-03-01');
    expect(verschuifDatum('2028-02-28', 1)).toBe('2028-02-29');
    expect(verschuifDatum('2026-12-31', 1)).toBe('2027-01-01');
    expect(verschuifDatum('2027-02-26', 0)).toBe('2027-02-26');
  });
});

describe('maakReeksRegels', () => {
  it('weigert geen vaste tijd bij meerdere dagen', () => {
    const uit = maakReeksRegels({ ...VELDEN, geen_vaste_tijd: true }, [], 3);
    expect(uit.ok).toBe(false);
  });

  const PLEKKEN: Wijziging[] = [
    { handeling: 'plek_toevoegen', rol_type: 'tapper', tijdelijk_id: 'n1' },
    { handeling: 'plek_toevoegen', rol_type: 'tapper', tijdelijk_id: 'n2' },
    { handeling: 'plek_toevoegen', rol_type: 'ober', tijdelijk_id: 'n3' },
  ];

  it('maakt per dag een regel met dezelfde gegevens, de datum en de deadline een dag verder, en de plekken geteld per rol', () => {
    const uit = maakReeksRegels(VELDEN, PLEKKEN, 3);
    if (!uit.ok) throw new Error('verwachtte regels');
    expect(uit.regels).toHaveLength(3);
    expect(uit.regels.map((regel) => regel.datum)).toEqual(['2027-02-26', '2027-02-27', '2027-02-28']);
    expect(uit.regels.map((regel) => regel.afmeld_deadline)).toEqual([
      '2027-02-24T20:00',
      '2027-02-25T20:00',
      '2027-02-26T20:00',
    ]);
    expect(uit.regels[1]).toMatchObject({
      naam: 'Donateurskaarten',
      starttijd: '18:00',
      eindtijd: '21:00',
      locatie: 'De Kuus',
      notitie: 'Neem een pen mee',
      min_aanwezigen: 4,
      groepen: ['g1'],
      plekken: [
        { rol_type: 'tapper', aantal: 2 },
        { rol_type: 'ober', aantal: 1 },
      ],
    });
    // Wat niet is ingevuld, gaat niet mee.
    expect(uit.regels[0]).not.toHaveProperty('verzameltijd');
    expect(uit.regels[0]).not.toHaveProperty('bus_vertrektijd');
  });

  it('laat een reeks zonder plekken en zonder doelgroep gewoon toe', () => {
    const uit = maakReeksRegels(
      { ...VELDEN, groepen: [], afmeld_deadline: null, min_aanwezigen: null },
      [],
      2,
    );
    if (!uit.ok) throw new Error('verwachtte regels');
    expect(uit.regels[0]).not.toHaveProperty('plekken');
    expect(uit.regels[0]).not.toHaveProperty('groepen');
    expect(uit.regels[0]).not.toHaveProperty('afmeld_deadline');
    expect(uit.regels[0]).not.toHaveProperty('min_aanwezigen');
  });

  it('weigert iemand op een plek zetten: de plekken van elke dag deel je apart in', () => {
    const uit = maakReeksRegels(
      VELDEN,
      [
        ...PLEKKEN,
        {
          handeling: 'toewijzen',
          tijdelijk_id: 'n1',
          verwachte_bezetter: null,
          lid_id: 'x',
        },
      ],
      2,
    );
    expect(uit.ok).toBe(false);
    if (!uit.ok) expect(uit.fouten.plekken).toBeTruthy();
  });

  it('werkt met wat het formulier zelf oplevert', () => {
    const uit = leesFormulier(
      formulier({
        naam: 'Donateurskaarten',
        datum: '2027-02-26',
        starttijd: '18:00',
        locatie: 'De Kuus',
        plek_toevoegen: ['tapper:n1', 'tapper:n2'],
        aantal_dagen: '2',
      }),
    );
    if (!uit.ok) throw new Error('verwachtte een geldig formulier');
    const reeks = maakReeksRegels(uit.velden, uit.wijzigingen, 2);
    if (!reeks.ok) throw new Error('verwachtte regels');
    expect(reeks.regels.map((regel) => regel.datum)).toEqual(['2027-02-26', '2027-02-27']);
    expect(reeks.regels[0]?.plekken).toEqual([{ rol_type: 'tapper', aantal: 2 }]);
  });
});

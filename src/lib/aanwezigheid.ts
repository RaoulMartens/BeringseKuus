// Aanwezigheid bijhouden (bestuur): wat de database geeft (aanwezigheid_lezen), de momenten per activiteit en de tellers. Zuivere logica zonder database; de regels (wie het
// mag, wat er wordt bewaard) staan in de database (migratie 20261207110000).

import { z } from 'zod';

import { rolLabel } from '@/lib/rollen';

export type Moment = 'heen' | 'terug' | 'aanwezig';

export const MOMENT_LABEL: Record<Moment, string> = {
  heen: 'Heen',
  terug: 'Terug',
  aanwezig: 'Aanwezig',
};

/** De momenten van een activiteit: met een bus twee (naar de activiteit toe en terug), zonder bus één. */
export function momentenVoor(busVertrektijd: string | null): Moment[] {
  return busVertrektijd ? ['heen', 'terug'] : ['aanwezig'];
}

/** Wat bij het kopje staat: "Heen: bus naar de activiteit", "Terug: bus naar huis". */
export function momentUitleg(moment: Moment): string {
  if (moment === 'heen') return 'Wie er in de bus naar de activiteit zit';
  if (moment === 'terug') return 'Wie er in de bus terug zit';
  return 'Wie er is';
}

export interface Persoon {
  lidId: string;
  voornaam: string;
  achternaam: string;
  extern: boolean;
  /** De rollen bij deze activiteit, als leesbare tekst ("Tapper"); leeg als de persoon geen dienst heeft. */
  rol: string;
  aangevinkt: Record<Moment, boolean>;
}

const Rij = z.object({
  lid_id: z.uuid(),
  voornaam: z.string(),
  achternaam: z.string(),
  extern: z.boolean(),
  rol: z.string().nullable(),
  heen: z.boolean(),
  terug: z.boolean(),
  aanwezig: z.boolean(),
});

/** Leest het antwoord van aanwezigheid_lezen; een regel die niet klopt valt weg. */
export function leesAanwezigheid(json: unknown): Persoon[] {
  const lijst = z.array(z.unknown()).safeParse(json);
  if (!lijst.success) return [];
  const uit: Persoon[] = [];
  for (const ruw of lijst.data) {
    const rij = Rij.safeParse(ruw);
    if (!rij.success) continue;
    const r = rij.data;
    uit.push({
      lidId: r.lid_id,
      voornaam: r.voornaam,
      achternaam: r.achternaam,
      extern: r.extern,
      rol: (r.rol ?? '')
        .split(', ')
        .filter(Boolean)
        .map((code) => rolLabel(code))
        .join(', '),
      aangevinkt: { heen: r.heen, terug: r.terug, aanwezig: r.aanwezig },
    });
  }
  return uit;
}

export function persoonNaam(p: Pick<Persoon, 'voornaam' | 'achternaam'>): string {
  return `${p.voornaam} ${p.achternaam}`.trim();
}

/** "23 van 27 aangevinkt". */
export function telTekst(aangevinkt: number, totaal: number): string {
  return `${aangevinkt} van ${totaal} aangevinkt`;
}

export function telAangevinkt(personen: readonly Persoon[], moment: Moment): number {
  return personen.filter((p) => p.aangevinkt[moment]).length;
}

export interface MomentSamenvatting {
  moment: Moment;
  label: string;
  aangevinkt: number;
  totaal: number;
}

/** Per moment hoeveel mensen er zijn aangevinkt van de mensen die komen: "Heen 24 van 26". */
export function samenvatting(
  personen: readonly Persoon[],
  momenten: readonly Moment[],
): MomentSamenvatting[] {
  return momenten.map((moment) => ({
    moment,
    label: MOMENT_LABEL[moment],
    aangevinkt: telAangevinkt(personen, moment),
    totaal: personen.length,
  }));
}

/** De foutcode van de database in woorden. */
export function vertaalAanwezigheidsfout(code: string): string {
  switch (code) {
    case 'geen_admin':
      return 'Je mag dit niet meer. Log opnieuw in met je code.';
    case 'geen_bezetter':
      return 'Deze activiteit bestaat niet meer.';
    case 'lid_onbekend':
      return 'Dit lid bestaat niet meer.';
    default:
      return 'Het aanvinken is niet gelukt. Probeer het nog eens.';
  }
}

// Afmeldingen bijwerken door het bestuur: wat de database geeft (afmeldingen_lezen) en de foutteksten. Zuivere logica zonder database; de regels (wie het mag, wie
// een plek heeft) staan in de database (migratie 20261210100000).

import { z } from 'zod';

import { rolLabel } from '@/lib/rollen';

export interface LidAfmelding {
  lidId: string;
  voornaam: string;
  achternaam: string;
  afgemeld: boolean;
  /** De plek(ken) bij deze activiteit als leesbare tekst ("Tapper"); leeg als het lid geen plek heeft. Met een plek kan hij niet worden afgemeld. */
  plek: string;
}

const Rij = z.object({
  lid_id: z.uuid(),
  voornaam: z.string(),
  achternaam: z.string(),
  afgemeld: z.boolean(),
  plek: z.string().nullable(),
});

/** Leest het antwoord van afmeldingen_lezen; een regel die niet klopt valt weg. */
export function leesAfmeldingen(json: unknown): LidAfmelding[] {
  const lijst = z.array(z.unknown()).safeParse(json);
  if (!lijst.success) return [];
  const uit: LidAfmelding[] = [];
  for (const ruw of lijst.data) {
    const rij = Rij.safeParse(ruw);
    if (!rij.success) continue;
    const r = rij.data;
    uit.push({
      lidId: r.lid_id,
      voornaam: r.voornaam,
      achternaam: r.achternaam,
      afgemeld: r.afgemeld,
      plek: (r.plek ?? '')
        .split(', ')
        .filter(Boolean)
        .map((code) => rolLabel(code))
        .join(', '),
    });
  }
  return uit;
}

export function telAfgemeld(leden: LidAfmelding[]): number {
  return leden.filter((l) => l.afgemeld).length;
}

export function vertaalAfmeldingsfout(code: string): string {
  switch (code) {
    case 'geen_admin':
      return 'Je mag dit niet meer. Log opnieuw in met je code.';
    case 'geen_bezetter':
      return 'Deze activiteit bestaat niet meer.';
    case 'activiteit_niet_open':
      return 'Deze activiteit is niet gepubliceerd.';
    case 'lid_onbekend':
      return 'Dit lid bestaat niet meer.';
    case 'heeft_plek':
      return 'Dit lid heeft een plek bij deze activiteit. Haal hem eerst van zijn plek in de indeling.';
    default:
      return 'Het opslaan is niet gelukt. Probeer het nog eens.';
  }
}

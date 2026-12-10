// Afmeldingen per lid (bestuur, 10-12-2026): hoe vaak ieder lid zich dit seizoen heeft afgemeld, en waarvoor. Zuivere logica zonder database: de gegevens komen uit
// src/app/beheer/afmeldingen/page.tsx. Het systeem telt en laat zien; het oordeelt niet.

export interface TotaalLid {
  id: string;
  voornaam: string;
  achternaam: string;
}

export interface TotaalActiviteit {
  id: string;
  naam: string;
  datum: string;
}

export interface TotaalAfmelding {
  lidId: string;
  activiteitId: string;
}

export interface AfmeldRegel {
  lid: TotaalLid;
  activiteiten: TotaalActiviteit[];
}

/**
 * Per lid de activiteiten waarvoor hij is afgemeld, op datum. Wie zich het vaakst afmeldde, staat bovenaan; gelijk op naam. Een afmelding voor een lid of
 * activiteit die niet in de lijsten staat (inactief, beheeraccount, ander seizoen) telt niet mee.
 */
export function maakAfmeldtotaal(
  leden: readonly TotaalLid[],
  activiteiten: readonly TotaalActiviteit[],
  afmeldingen: readonly TotaalAfmelding[],
): AfmeldRegel[] {
  const perId = new Map(activiteiten.map((a) => [a.id, a]));
  const perLid = new Map<string, TotaalActiviteit[]>();
  for (const afmelding of afmeldingen) {
    const activiteit = perId.get(afmelding.activiteitId);
    if (!activiteit) continue;
    const lijst = perLid.get(afmelding.lidId) ?? [];
    lijst.push(activiteit);
    perLid.set(afmelding.lidId, lijst);
  }
  const naam = (l: TotaalLid) => `${l.voornaam} ${l.achternaam}`;
  return leden
    .map((lid) => ({
      lid,
      activiteiten: [...(perLid.get(lid.id) ?? [])].sort(
        (a, b) => a.datum.localeCompare(b.datum) || a.naam.localeCompare(b.naam, 'nl'),
      ),
    }))
    .sort(
      (a, b) => b.activiteiten.length - a.activiteiten.length || naam(a.lid).localeCompare(naam(b.lid), 'nl'),
    );
}

/** "1 keer afgemeld", "3 keer afgemeld", "Niet afgemeld". */
export function afgemeldTekst(aantal: number): string {
  return aantal === 0 ? 'Niet afgemeld' : `${aantal} keer afgemeld`;
}

/** "2026/2027" voor het seizoen dat in 2026 begint. */
export function seizoenTekst(beginjaar: number): string {
  return `${beginjaar}/${beginjaar + 1}`;
}

// Van de rijen uit public.agenda_feed naar afspraken in het agendabestand (UC-008). Zuivere logica, zonder database.
//
// De afspraak begint bij het verzamelen (daar moet je zijn), anders bij de start. In de omschrijving staat de avond in volgorde, zoals
// het kaartje in de app: verzamelen, bus, begin; dan je eigen dienst en de notitie, en de link naar de activiteit in het platform.

import { z } from 'zod';

import type { Afspraak } from './ics';

const TIJD = z.string().regex(/^\d{2}:\d{2}$/);
const MOMENT = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);

const FEEDRIJ = z.object({
  id: z.uuid(),
  naam: z.string(),
  begin: MOMENT,
  einde: MOMENT,
  verzameltijd: TIJD.nullable(),
  starttijd: TIJD.nullable(),
  bus_vertrektijd: TIJD.nullable(),
  bus_locatie: z.string().nullable(),
  locatie: z.string().nullable(),
  notitie: z.string().nullable(),
  versie: z.number().int(),
  bijgewerkt: z.string(),
  rollen: z.array(z.string()),
});

const FEED = z.union([
  z.object({ gevonden: z.literal(false) }),
  z.object({ gevonden: z.literal(true), activiteiten: z.array(FEEDRIJ) }),
]);

export type FeedRij = z.infer<typeof FEEDRIJ>;

/** Het antwoord van agenda_feed; een onverwachte vorm is een fout (de route geeft dan 503, geen lege agenda). */
export function leesFeed(
  antwoord: unknown,
): { gevonden: false } | { gevonden: true; activiteiten: FeedRij[] } {
  return FEED.parse(antwoord);
}

/** Wat er in de agenda staat als omschrijving: de avond in volgorde, je dienst, de notitie. */
export function omschrijving(rij: FeedRij): string {
  const regels: string[] = [];
  if (rij.verzameltijd) regels.push(`Verzamelen ${rij.verzameltijd}`);
  if (rij.bus_vertrektijd) {
    regels.push(`Bus vertrekt ${rij.bus_vertrektijd}${rij.bus_locatie ? `, vanaf ${rij.bus_locatie}` : ''}`);
  }
  if (rij.starttijd) regels.push(`Begint ${rij.starttijd}`);
  if (rij.rollen.length > 0) regels.push(`Jouw dienst: ${rij.rollen.join(', ').toLowerCase()}`);
  if (rij.notitie) regels.push('', rij.notitie);
  return regels.join('\n');
}

/** Een rij uit de feed als afspraak; `adres` is het adres van het platform, voor de link naar de activiteit. */
export function maakAfspraak(rij: FeedRij, adres: string): Afspraak {
  const gewijzigd = new Date(rij.bijgewerkt);
  return {
    uid: `${rij.id}@ledenplatform`,
    titel: rij.rollen.length > 0 ? `${rij.naam} (${rij.rollen.join(', ').toLowerCase()})` : rij.naam,
    begin: rij.begin,
    einde: rij.einde > rij.begin ? rij.einde : rij.begin,
    ...(rij.locatie ? { locatie: rij.locatie } : {}),
    omschrijving: omschrijving(rij),
    url: `${adres}/programma/${rij.id}`,
    volgnummer: rij.versie,
    ...(Number.isNaN(gewijzigd.getTime()) ? {} : { gewijzigd }),
  };
}

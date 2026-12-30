// Het wijzigingenlog bekijken (UC-015, wireframe admin-wijzigingen): wat de database geeft (wijzigingen_lezen), per dag gegroepeerd, met het
// filter en de link naar de activiteit of het lid. Zuivere logica zonder database; de regels (wie het mag, wat er niet in staat) staan in de
// database (migratie 20261127120000).

import { z } from 'zod';

import { plekWoord, rolBij, rolInZin } from './rollen';

export const PER_PAGINA = 50;

export const SOORTEN = ['alles', 'diensten', 'activiteiten', 'afmeldingen', 'leden', 'beheer'] as const;
export type Soort = (typeof SOORTEN)[number];

export const SOORT_LABEL: Record<Soort, string> = {
  alles: 'Alles',
  diensten: 'Diensten',
  activiteiten: 'Activiteiten',
  afmeldingen: 'Afmeldingen',
  leden: 'Leden',
  beheer: 'Beheer',
};

/** Het filter uit de adresbalk; alles wat we niet kennen is "alles". */
export function leesSoort(waarde: unknown): Soort {
  const eerste: unknown = Array.isArray(waarde) ? (waarde[0] as unknown) : waarde;
  return SOORTEN.find((s) => s === eerste) ?? 'alles';
}

export interface Wijziging {
  id: number;
  moment: string;
  door: string;
  omschrijving: string;
  doel: { soort: 'activiteit' | 'afmeldingen' | 'lid'; id: string } | null;
}

const Rij = z.object({
  id: z.number(),
  moment: z.string(),
  door: z.string(),
  omschrijving: z.string(),
  doel_soort: z.enum(['activiteit', 'afmeldingen', 'lid']).nullable(),
  doel_id: z.uuid().nullable(),
});

/** De velden van een activiteit zoals het formulier ze noemt; het log bewaart de kolomnaam. */
const VELD_IN_ZIN: Record<string, string> = {
  bus_vertrektijd: 'busvertrek',
  bus_locatie: 'vertrekplaats van de bus',
  afmeld_deadline: 'afmeld-deadline Raad van Elf',
  afmeld_deadline_aanhang: 'afmeld-deadline aanhang',
  min_aanwezigen: 'minimaal aanwezig',
  extern: 'externe bijeenkomst',
};
const veldInZin = (kolom: string): string => VELD_IN_ZIN[kolom] ?? kolom.replaceAll('_', ' ');
const hoofdletter = (tekst: string): string => tekst.charAt(0).toUpperCase() + tekst.slice(1);

/**
 * Een regel uit de database die technisch is, in woorden. Het log bewaart de code van een rol ("oud_papier_ophalen"), de kolomnaam van een
 * veld ("afmeld_deadline") en in het beheerspoor een UTC-tijd. Het log zelf verandert niet: ook oude regels worden zo leesbaar.
 */
export function leesbaar(omschrijving: string): string {
  if (/^beheerder_sinds /.test(omschrijving)) return 'Toegang van een beheerder bevestigd';
  return omschrijving
    .replace(
      /^(.+?) ingedeeld als (.+?) bij /,
      (_, wie: string, rol: string) => `${wie} ingedeeld ${rolBij(rol)} bij `,
    )
    .replace(
      /^Plek (.+?) (toegevoegd|weggehaald) bij /,
      (_, rol: string, wat: string) => `${hoofdletter(plekWoord(rol))} ${wat} bij `,
    )
    .replace(
      /^(.+?) nam de dienst (.+?) van /,
      (_, wie: string, rol: string) => `${wie} nam de dienst ${rolInZin(rol)} van `,
    )
    .replace(
      /^(.+) van (.+?) bij (.+ \(\d{2}-\d{2}-\d{4}\)) af$/,
      (_, wie: string, rol: string, waar: string) => `${wie} van ${rolInZin(rol)} bij ${waar} af`,
    )
    .replace(
      /( \(\d{2}-\d{2}-\d{4}\)): ([a-z_]+(?:, [a-z_]+)*) gewijzigd$/,
      (_, datum: string, velden: string) =>
        `${datum}: ${velden.split(', ').map(veldInZin).join(', ')} gewijzigd`,
    );
}

const BAK = /^bak (aan|uit), (\d+) plekken$/;

/** De activiteiten waarvan de naam nodig is: een regel over de bak noemt in het log alleen het aantal plekken. */
export function bakActiviteiten(regels: Wijziging[]): string[] {
  const ids = regels.flatMap((r) =>
    BAK.test(r.omschrijving) && r.doel?.soort === 'activiteit' ? [r.doel.id] : [],
  );
  return [...new Set(ids)];
}

/** "bak aan, 14 plekken" wordt "Bak bijgewerkt bij Bonte Avond (15-01-2027), 14 plekken"; andere regels blijven zoals ze zijn. */
export function metBaknaam(
  regel: Wijziging,
  activiteiten: { id: string; naam: string; datum: string }[],
): Wijziging {
  const bak = BAK.exec(regel.omschrijving);
  if (!bak) return regel;
  const activiteit = activiteiten.find((a) => a.id === regel.doel?.id);
  const bij = activiteit
    ? ` bij ${activiteit.naam} (${activiteit.datum.split('-').reverse().join('-')})`
    : '';
  const omschrijving = bak[1] === 'uit' ? `Bak uitgezet${bij}` : `Bak bijgewerkt${bij}, ${bak[2]} plekken`;
  return { ...regel, omschrijving };
}

/** Leest het antwoord van wijzigingen_lezen; een regel die niet klopt valt weg. */
export function leesWijzigingen(json: unknown): Wijziging[] {
  const lijst = z.array(z.unknown()).safeParse(json);
  if (!lijst.success) return [];
  const uit: Wijziging[] = [];
  for (const ruw of lijst.data) {
    const rij = Rij.safeParse(ruw);
    if (!rij.success) continue;
    const r = rij.data;
    uit.push({
      id: r.id,
      moment: r.moment,
      door: r.door,
      omschrijving: leesbaar(r.omschrijving),
      doel: r.doel_soort && r.doel_id ? { soort: r.doel_soort, id: r.doel_id } : null,
    });
  }
  return uit;
}

/** Waar een regel naartoe linkt, als het kan. */
export function doelHref(w: Pick<Wijziging, 'doel'>): string | null {
  if (!w.doel) return null;
  if (w.doel.soort === 'activiteit') return `/beheer/activiteiten/${w.doel.id}`;
  if (w.doel.soort === 'afmeldingen') return `/beheer/activiteiten/${w.doel.id}/afmeldingen`;
  return `/beheer/leden/${w.doel.id}`;
}

/** De pagina met het filter en, om verder terug te bladeren, het id van de laatste regel die je zag. */
export function wijzigingenHref(soort: Soort, voor?: number): string {
  const delen = [
    ...(soort === 'alles' ? [] : [`soort=${soort}`]),
    ...(voor === undefined ? [] : [`voor=${voor}`]),
  ];
  return delen.length > 0 ? `/beheer/wijzigingen?${delen.join('&')}` : '/beheer/wijzigingen';
}

const TIJDZONE = 'Europe/Amsterdam';

function dagSleutel(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIJDZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/** "Vandaag", "Gisteren" of "Dinsdag 19 januari", in de tijd van Nederland. */
export function dagKop(moment: string, nu: Date): string {
  const d = new Date(moment);
  const sleutel = dagSleutel(d);
  if (sleutel === dagSleutel(nu)) return 'Vandaag';
  if (sleutel === dagSleutel(new Date(nu.getTime() - 86_400_000))) return 'Gisteren';
  const tekst = new Intl.DateTimeFormat('nl-NL', {
    timeZone: TIJDZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(d);
  return tekst.charAt(0).toUpperCase() + tekst.slice(1);
}

/** "14:32". */
export function uurTekst(moment: string): string {
  return new Intl.DateTimeFormat('nl-NL', {
    timeZone: TIJDZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(moment));
}

/** De regels per dag, in de volgorde waarin ze binnenkomen (nieuw naar oud). */
export function groepeerPerDag(
  regels: Wijziging[],
  nu: Date,
): { kop: string; sleutel: string; regels: Wijziging[] }[] {
  const uit: { kop: string; sleutel: string; regels: Wijziging[] }[] = [];
  for (const regel of regels) {
    const sleutel = dagSleutel(new Date(regel.moment));
    const laatste = uit[uit.length - 1];
    if (laatste && laatste.sleutel === sleutel) laatste.regels.push(regel);
    else uit.push({ kop: dagKop(regel.moment, nu), sleutel, regels: [regel] });
  }
  return uit;
}

/** De foutcode van de database in woorden. */
export function vertaalLogfout(code: string): string {
  return code === 'geen_admin'
    ? 'Je mag dit niet meer. Log opnieuw in met je code.'
    : 'Het log is niet te lezen. Probeer het nog eens; blijft het misgaan, laat het dan weten.';
}

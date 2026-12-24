// Wat een lid van een activiteit ziet (UC-001, wireframes welkom, welkom-leeg, welkom-twee en activiteit-optocht): welke
// activiteit(en) het welkomscherm toont, de tijdlijn van de avond, de rolbezetting zoals een lid die ziet en wat er over
// jouw eigen plek staat. Alles hier is zuivere logica zonder database, zodat de grenzen (vandaag, twee activiteiten op één
// dag, een activiteit zonder bus) met tests vast te leggen zijn.

import { isGeweest, langeDag, tijdTekst, type ActiviteitStatus } from '@/lib/programma';
import { rolBij, rolLabel as rolLabelVan, vergelijkRollen } from '@/lib/rollen';

/** Een activiteit zoals een lid hem leest (de view mijn_activiteiten). */
export interface LedenActiviteit {
  id: string;
  naam: string;
  /** YYYY-MM-DD */
  datum: string;
  verzameltijd: string | null;
  starttijd: string | null;
  eindtijd: string | null;
  locatie: string | null;
  busVertrektijd: string | null;
  busLocatie: string | null;
  notitie: string | null;
  status: ActiviteitStatus;
  /** Het eindmoment als tijdstip met tijdzone (R16). */
  eindigtOm: string;
}

/** Een kalenderdag verder, als YYYY-MM-DD (rekenen op de kalender, niet op een tijdstip: de zomertijd telt dus niet mee). */
export function volgendeDag(datum: string): string {
  const d = new Date(`${datum}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * De activiteiten van het welkomscherm: alle gepubliceerde die lopen of vandaag nog komen (een activiteit van gisteren die
 * na middernacht nog duurt, hoort daarbij), op tijd; is dat er geen, dan alle van de eerstvolgende dag waarop er iets is
 * (UC-001 stap 1 en AF-8). Een afgelopen activiteit verdwijnt, ook als hij vandaag was (R16). Concepten en geannuleerde activiteiten telt het scherm niet mee (R15).
 */
export function kiesWelkom(activiteiten: LedenActiviteit[], vandaag: string, nu: Date): LedenActiviteit[] {
  const komende = activiteiten
    .filter((a) => a.status === 'gepubliceerd' && !isGeweest(a, nu))
    .sort((a, b) => {
      if (a.datum !== b.datum) return a.datum < b.datum ? -1 : 1;
      const ta = a.starttijd ?? a.verzameltijd ?? '99:99';
      const tb = b.starttijd ?? b.verzameltijd ?? '99:99';
      if (ta !== tb) return ta < tb ? -1 : 1;
      return a.naam.localeCompare(b.naam, 'nl');
    });
  // Wat al loopt of vandaag nog komt, gaat voor; dat is ook een activiteit van gisteren die na middernacht nog duurt (R16).
  const lopend = komende.filter((a) => a.datum <= vandaag);
  if (lopend.length > 0) return lopend;
  const eerste = komende[0];
  return eerste ? komende.filter((a) => a.datum === eerste.datum) : [];
}

function hoofdletter(tekst: string): string {
  return tekst.charAt(0).toUpperCase() + tekst.slice(1);
}

/** Het label boven de naam: "Vandaag, vrijdag 22 januari", "Morgen, vrijdag 22 januari" of "Zaterdag 6 februari". */
export function dagLabel(datum: string, vandaag: string): string {
  const lang = langeDag(datum);
  if (datum === vandaag) return `Vandaag, ${lang}`;
  if (datum === volgendeDag(vandaag)) return `Morgen, ${lang}`;
  return hoofdletter(lang);
}

export interface Stop {
  /** HH:MM */
  tijd: string;
  wat: string;
  /** Wie een icoon naast de naam wil (de bus). */
  icoon?: 'bus';
  /** De plaats bij deze stop: waar je verzamelt (bij de bus, of bij de locatie zonder bus) en waar de activiteit is. */
  plek?: string;
}

/**
 * De tijdlijn van de avond, in volgorde van gebeuren: verzamelen, bus vertrekt, begint, is afgelopen. Alleen wat is
 * ingevuld (ontwerpregel). De plaats hangt aan de stop waar je dan bent:
 *
 * - Met een bus verzamel je bij de bus, dus de vertrekplaats van de bus hangt aan Verzamelen (of aan Bus vertrekt als er geen
 *   verzameltijd is), en de locatie hangt aan Begint: dáár ga je naartoe. De opdrachtgever zei dat leden bij de bus verzamelen.
 * - Zonder bus verzamel je bij de locatie, dus die hangt aan Verzamelen (of aan de eerste stop die er is).
 *
 * `busLocatie` is de vertrekplaats die bij de activiteit staat, of de vaste plek van de vereniging als die leeg is (zie
 * leesActiviteitVoorLid).
 */
export function maakTijdlijn(a: LedenActiviteit): Stop[] {
  const stops: Stop[] = [];
  const voeg = (tijd: string | null, wat: string, extra: Partial<Stop> = {}) => {
    const tekst = tijdTekst(tijd);
    if (tekst) stops.push({ tijd: tekst, wat, ...extra });
  };
  voeg(a.verzameltijd, 'Verzamelen');
  voeg(a.busVertrektijd, 'Bus vertrekt', { icoon: 'bus' });
  voeg(a.starttijd, 'Begint');
  voeg(a.eindtijd, 'Is afgelopen');
  // Geen vaste tijd (opdrachtgever, 11-12-2026): ieder kiest zelf wanneer die dag. Eén regel, zodat de locatie toch een plek heeft.
  if (stops.length === 0) stops.push({ tijd: 'Hele dag', wat: 'Kies zelf je tijd' });

  const locatie = a.locatie?.trim();
  const busplek = a.busLocatie?.trim();
  const metBus = stops.some((stop) => stop.icoon === 'bus');
  const zet = (stop: Stop | undefined, plek: string | undefined) => {
    if (stop && plek && !stop.plek) stop.plek = plek;
  };

  if (metBus) {
    // Waar je verzamelt: bij de bus. Zonder verzameltijd is het de stop van de bus zelf.
    zet(
      stops.find((stop) => stop.wat === 'Verzamelen') ?? stops.find((stop) => stop.icoon === 'bus'),
      busplek,
    );
    // Waar je naartoe gaat: de locatie, bij de stop waar de activiteit begint.
    zet(
      stops.find((stop) => stop.wat === 'Begint') ?? stops.find((stop) => stop.wat === 'Is afgelopen'),
      locatie,
    );
  } else {
    zet(stops[0], locatie);
  }
  return stops;
}

// ===== Rolbezetting =====

/** De naam van een rol op het scherm van een lid; de bak is geen dienst en heeft hier geen naam. */
export function rolLabel(rol: string): string | null {
  return rol === 'bak' || rol === '' ? null : rolLabelVan(rol);
}

/** Een bezette plek, zoals een lid hem leest: een lege plek ziet een lid niet (R13). */
export interface BezettePlek {
  rol: string;
  lidId: string;
  naam: string;
}

export interface Rolgroep {
  rol: string;
  label: string;
  namen: { lidId: string; naam: string; jij: boolean }[];
}

/** De bezette plekken per rol, in de volgorde van het scherm (de vaste rollen eerst, een eigen rol daarna); de bak komt er niet in. */
export function groepeerRollen(plekken: BezettePlek[], eigenLidId: string): Rolgroep[] {
  const rollen = [...new Set(plekken.map((plek) => plek.rol))].sort(vergelijkRollen);
  return rollen.flatMap((rol) => {
    const label = rolLabel(rol);
    if (label === null) return [];
    const namen = plekken
      .filter((plek) => plek.rol === rol)
      .map((plek) => ({ lidId: plek.lidId, naam: plek.naam, jij: plek.lidId === eigenLidId }));
    return [{ rol, label, namen }];
  });
}

/**
 * Het nummer dat bij de eindverantwoordelijke op het scherm hoort, of niets. De plekken en het contact (de database-
 * functie contact_eindverantwoordelijke) komen uit aparte aanvragen; ze moeten over dezelfde persoon gaan (CR-09).
 */
export function telefoonBijEindverantwoordelijke(
  plekken: BezettePlek[],
  contact: { naam: string; telefoon: string } | null,
): string | null {
  if (!contact) return null;
  const eindverantwoordelijke = plekken.find((plek) => plek.rol === 'eindverantwoordelijke');
  return eindverantwoordelijke?.naam === contact.naam ? contact.telefoon : null;
}

/** Staat er behalve de eindverantwoordelijke niemand op de plekken? Dan is de indeling nog niet gemaakt (UC-001 AF-7). */
export function isNogNietIngedeeld(groepen: Rolgroep[]): boolean {
  return groepen.every((groep) => groep.rol === 'eindverantwoordelijke');
}

// ===== Jouw status =====

/**
 * Wat er over jou bij deze activiteit staat: afgemeld, of aanwezig met je rol(len) of zonder dienst. Een mens heeft hooguit
 * een plek per activiteit (geen dubbelboeking), maar de lijst staat open voor meer.
 */
export interface Jouwstatus {
  naam: string;
  afgemeld: boolean;
  /** De codes van de rollen waarin je staat ("tapper", "bob"); leeg als je geen dienst hebt. Ook maakAanbod leest ze. */
  rollen: string[];
}

/**
 * Een plek in de bak (BA-8) is geen dienst maar telt als beheerrol (R23): `rollen` bevat dan "bak", zodat je geen knop Afmelden
 * krijgt maar het nummer van de eindverantwoordelijke (maakAanbod in src/lib/afmelden.ts).
 */
export function maakJouwstatus(
  naam: string,
  groepen: Rolgroep[],
  afgemeld: boolean,
  inBak = false,
): Jouwstatus {
  const rollen = groepen.flatMap((groep) => (groep.namen.some((n) => n.jij) ? [groep.rol] : []));
  return { naam, afgemeld, rollen: inBak ? [...rollen, 'bak'] : rollen };
}

/**
 * De zin van het statuspaneel: "Je staat op aanwezig als werker.", "Je staat op aanwezig, zonder dienst.", "Je zit in de bak." of
 * "Je bent afgemeld." Is de activiteit geweest, dan staat de zin in de verleden tijd.
 */
export function statusZin(
  status: Jouwstatus,
  geweest = false,
): { soort: 'aanwezig' | 'afgemeld'; tekst: string } {
  const sta = geweest ? 'stond' : 'staat';
  if (status.afgemeld)
    return { soort: 'afgemeld', tekst: geweest ? 'Je was afgemeld.' : 'Je bent afgemeld.' };
  const diensten = status.rollen.filter((rol) => rol !== 'bak');
  if (diensten.length === 0 && status.rollen.length > 0)
    return { soort: 'aanwezig', tekst: geweest ? 'Je zat in de bak.' : 'Je zit in de bak.' };
  if (status.rollen.length === 0)
    return { soort: 'aanwezig', tekst: `Je ${sta} op aanwezig, zonder dienst.` };
  return {
    soort: 'aanwezig',
    tekst: `Je ${sta} op aanwezig ${rolBij(...diensten)}.`,
  };
}

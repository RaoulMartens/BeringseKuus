// Wat er in een beheerformulier is gewijzigd en nog niet opgeslagen (UC-004 AF-9): het verschil tussen de waarden waarmee het scherm
// opende en wat er nu staat, als korte regels voor "4 wijzigingen weggooien?" en als veldnamen voor de stip bij een veld. Zuivere
// logica zonder browser; het formulier zelf (FormData) is de bron, zodat hier precies staat wat Opslaan zou versturen.

import { PLEK_HELPER, PLEK_LEEGMAKEN, PLEK_WEGHALEN, helperVeld } from './activiteitformulier';
import { bakUitTekst } from './bak';
import { korteDatum } from './programma';
import { plekWoord, rolBij, rolLabel } from './rollen';

export type Invoer = Record<string, string[]>;

export interface Verschil {
  /** Eén regel per wijziging. */
  teksten: string[];
  /** De namen van de gewijzigde velden. */
  velden: string[];
}

/** De tekstwaarden van een formulier per naam; velden die Next zelf toevoegt ($ACTION…) tellen niet mee. */
export function leesInvoer(formulier: FormData): Invoer {
  const uit: Invoer = {};
  for (const [naam, waarde] of formulier.entries()) {
    if (typeof waarde !== 'string' || naam.startsWith('$')) continue;
    (uit[naam] ??= []).push(waarde);
  }
  return uit;
}

/** Staat er in het formulier precies hetzelfde als bij het openen? Strenger dan de lijst met wijzigingen: bij twijfel is het anders. */
export function zelfdeInvoer(a: Invoer, b: Invoer): boolean {
  const namen = Object.keys(a);
  return (
    namen.length === Object.keys(b).length &&
    namen.every((naam) => JSON.stringify(a[naam]) === JSON.stringify(b[naam]))
  );
}

export interface ActiviteitNamen {
  /** De plekken waarmee het scherm opende. */
  plekken: { id: string; rol: string; bezetter: string | null }[];
  /** De plek van de eindverantwoordelijke; leeg bij een nieuwe activiteit. */
  eindverantwoordelijke: { slotId: string | null; naam: string | null };
  /** De namen van de leden en externe helpers, per id. */
  leden: Record<string, string>;
  groepen: Record<string, string>;
}

const LEEG = 'leeg';
const gelijk = (waarde: string): string => waarde;

const dagTijd = (waarde: string): string => {
  const [datum = '', tijd = ''] = waarde.split('T');
  return `${korteDatum(datum)} ${tijd}`;
};

const VELDEN: { naam: string; label: string; toon: (waarde: string) => string }[] = [
  { naam: 'naam', label: 'Naam', toon: gelijk },
  { naam: 'datum', label: 'Datum', toon: korteDatum },
  { naam: 'verzameltijd', label: 'Verzameltijd', toon: gelijk },
  { naam: 'starttijd', label: 'Starttijd', toon: gelijk },
  { naam: 'eindtijd', label: 'Eindtijd', toon: gelijk },
  { naam: 'aantal_dagen', label: 'Aantal dagen', toon: gelijk },
  { naam: 'locatie', label: 'Locatie', toon: gelijk },
  { naam: 'bus_vertrektijd', label: 'Busvertrek', toon: gelijk },
  { naam: 'bus_locatie', label: 'Andere vertrekplaats', toon: gelijk },
  { naam: 'afmeld_deadline', label: 'Afmeld-deadline Raad van Elf', toon: dagTijd },
  { naam: 'min_aanwezigen', label: 'Minimaal aanwezig', toon: gelijk },
  { naam: 'afmeld_deadline_aanhang', label: 'Afmeld-deadline aanhang', toon: dagTijd },
];

const VINKJES = [
  { naam: 'geen_vaste_tijd', label: 'Geen vaste tijd' },
  { naam: 'extern', label: 'Externe bijeenkomst' },
];

const eerste = (invoer: Invoer, naam: string): string => (invoer[naam]?.[0] ?? '').trim();

/** Alles wat er in het activiteitformulier anders is dan toen het opende. */
export function verschilActiviteit(begin: Invoer, nu: Invoer, namen: ActiviteitNamen): Verschil {
  const teksten: string[] = [];
  const velden: string[] = [];
  const naamVan = (id: string): string => namen.leden[id] ?? 'Onbekend';

  for (const { naam, label, toon } of VELDEN) {
    // Een veld dat er niet is (een activiteit die al is geweest) of niet meer meedoet, telt niet.
    if (!(naam in begin) || !(naam in nu)) continue;
    const was = eerste(begin, naam);
    const is = eerste(nu, naam);
    if (was === is) continue;
    velden.push(naam);
    teksten.push(`${label} ${was ? toon(was) : LEEG} → ${is ? toon(is) : LEEG}`);
  }
  for (const { naam, label } of VINKJES) {
    if (naam in begin === naam in nu) continue;
    velden.push(naam);
    teksten.push(`${label} ${naam in nu ? 'aangezet' : 'uitgezet'}`);
  }

  const groepen = (invoer: Invoer): string => {
    const gekozen = invoer.groep ?? [];
    return gekozen.length === 0
      ? 'Iedereen'
      : gekozen
          .map((id) => namen.groepen[id] ?? 'Onbekend')
          .sort((a, b) => a.localeCompare(b, 'nl'))
          .join(', ');
  };
  if (groepen(begin) !== groepen(nu)) {
    velden.push('groep');
    teksten.push(`Voor wie: ${groepen(begin)} → ${groepen(nu)}`);
  }
  if ('notitie' in nu && eerste(begin, 'notitie') !== eerste(nu, 'notitie')) {
    velden.push('notitie');
    teksten.push('Belangrijk om te weten gewijzigd');
  }

  // ===== de plekken =====
  /** Wie er nu op een plek is gekozen; null als er niemand staat. */
  const gekozen = (veld: string): string | null => {
    const waarde = eerste(nu, veld);
    if (waarde === '' || waarde === PLEK_LEEGMAKEN || waarde === PLEK_WEGHALEN) return null;
    if (waarde === PLEK_HELPER) return eerste(nu, helperVeld(veld)) || 'Iemand van buiten de vereniging';
    return naamVan(waarde);
  };
  const wissel = (veld: string, rol: string, stond: string | null): void => {
    const wie = gekozen(veld);
    if (stond && wie) teksten.push(`${stond} vervangen door ${wie} (${rolLabel(rol)})`);
    else if (stond) teksten.push(`${stond} eraf gehaald (${rolLabel(rol)})`);
    else if (wie) teksten.push(`${wie} ingedeeld ${rolBij(rol)}`);
  };

  const weg = nu.plek_weghalen ?? [];
  for (const plek of namen.plekken) {
    const veld = `plek_${plek.id}`;
    if (weg.includes(plek.id)) {
      teksten.push(`Lege ${plekWoord(plek.rol)} weggehaald`);
      continue;
    }
    if (eerste(begin, veld) === eerste(nu, veld)) continue;
    if (eerste(nu, veld) === PLEK_WEGHALEN) {
      teksten.push(`${plek.bezetter ?? 'Onbekend'} eraf gehaald, met de plek (${rolLabel(plek.rol)})`);
      continue;
    }
    wissel(veld, plek.rol, plek.bezetter);
  }
  for (const waarde of nu.plek_toevoegen ?? []) {
    const [rol = '', tijdelijk = ''] = waarde.split(':');
    const wie = gekozen(`plek_nieuw_${tijdelijk}`);
    teksten.push(`${hoofdletter(plekWoord(rol))} erbij${wie ? `: ${wie}` : ''}`);
  }
  if (gekozen('plek_bob')) wissel('plek_bob', 'bob', null);
  const ev = namen.eindverantwoordelijke;
  const evVeld = ev.slotId ? `plek_${ev.slotId}` : 'plek_eindverantwoordelijke';
  if (eerste(begin, evVeld) !== eerste(nu, evVeld)) wissel(evVeld, 'eindverantwoordelijke', ev.naam);

  teksten.push(...verschilBak(eerste(begin, 'bak'), eerste(nu, 'bak'), naamVan));
  return { teksten, velden };
}

function hoofdletter(tekst: string): string {
  return tekst.charAt(0).toUpperCase() + tekst.slice(1);
}

function verschilBak(begin: string, nu: string, naamVan: (id: string) => string): string[] {
  if (begin === nu) return [];
  const was = bakUitTekst(begin);
  const is = bakUitTekst(nu);
  if (!is) return [];
  if (!was?.actief || !is.actief) {
    return Boolean(was?.actief) === is.actief ? [] : [is.actief ? 'Bak aangezet' : 'Bak uitgezet'];
  }
  const teksten: string[] = [];
  for (const plek of was.plekken) {
    const nieuw = is.plekken.find((p) => p.slotId === plek.slotId);
    const stond = plek.bezetterId ? naamVan(plek.bezetterId) : null;
    if (!nieuw) {
      teksten.push(stond ? `${stond} uit de bak gehaald, met de plek` : 'Lege plek in de bak weggehaald');
    } else if (nieuw.bezetterId !== plek.bezetterId) {
      const komt = nieuw.bezetterId ? naamVan(nieuw.bezetterId) : null;
      if (stond && komt) teksten.push(`${stond} in de bak vervangen door ${komt}`);
      else if (stond) teksten.push(`${stond} uit de bak gehaald`);
      else if (komt) teksten.push(`${komt} in de bak gezet`);
    }
  }
  for (const plek of is.plekken.filter((p) => p.slotId === null)) {
    teksten.push(plek.bezetterId ? `${naamVan(plek.bezetterId)} in de bak gezet` : 'Plek in de bak erbij');
  }
  return teksten;
}

export interface LidWaarden {
  telefoon: string;
  groepen: string[];
  aanmerkingen: string[];
}

/** Wat er bij een lid is gewijzigd; per groep en per bijzondere rol één regel. */
export function verschilLid(
  begin: LidWaarden,
  nu: LidWaarden,
  namen: { groepen: Record<string, string>; aanmerkingen: Record<string, string> },
): string[] {
  const teksten: string[] = [];
  const was = begin.telefoon.trim();
  const is = nu.telefoon.trim();
  if (was !== is) teksten.push(`Telefoonnummer ${was || LEEG} → ${is || LEEG}`);
  const lijst = (a: string[], b: string[], toon: (id: string) => string, woord: string) => {
    for (const id of a) if (!b.includes(id)) teksten.push(`${toon(id)} ${woord}`);
  };
  const groep = (id: string) => `Groep ${namen.groepen[id] ?? 'Onbekend'}`;
  const rol = (id: string) => `“${namen.aanmerkingen[id] ?? id}”`;
  lijst(nu.groepen, begin.groepen, groep, 'erbij');
  lijst(begin.groepen, nu.groepen, groep, 'eraf');
  lijst(nu.aanmerkingen, begin.aanmerkingen, rol, 'aangezet');
  lijst(begin.aanmerkingen, nu.aanmerkingen, rol, 'uitgezet');
  return teksten;
}

/** De vraag als titel van de pagina. */
export function weggooiVraag(aantal: number, nieuw: boolean): string {
  if (nieuw) return 'Nieuwe activiteit weggooien?';
  return aantal === 1 ? '1 wijziging weggooien?' : `${aantal} wijzigingen weggooien?`;
}

/**
 * Het adres waar een klik op een link heen gaat, of null als de klik de pagina niet verlaat (zelfde pagina, bellen, mailen, een andere
 * site). Een andere site sluit het scherm wel af; daarvoor vraagt de browser het zelf.
 */
export function wegVanPagina(href: string, huidig: string): string | null {
  const doel = new URL(href, huidig);
  const hier = new URL(huidig);
  if (doel.origin !== hier.origin) return null;
  if (doel.pathname === hier.pathname && doel.search === hier.search) return null;
  return doel.pathname + doel.search + doel.hash;
}

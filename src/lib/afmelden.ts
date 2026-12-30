// Afmelden en je afmelding intrekken (UC-003, Datamodel-fase-3.md): wat de schermen zeggen en wanneer de knoppen er staan.
// Alles hier is zuivere logica zonder database, zodat de grenzen met tests vast te leggen zijn. De database beslist (meld_af,
// trek_afmelding_in); dit bepaalt alleen wat een lid ervan ziet en leest.

import { leesDetail } from '@/lib/activiteitformulier';
import { isRuilbaar } from '@/lib/ruilen';

/** Wat een formulier van afmelden of intrekken teruggeeft bij een fout; bij succes stuurt de server door naar een andere pagina. */
export interface AfmeldStaat {
  melding: string | null;
  /** Wat het lid had getypt, terug in het veld na een fout: een formulier dat een antwoord krijgt, maakt zijn velden anders leeg. */
  toelichting?: string;
}

/** Een serveractie van afmelden of intrekken, zoals de formulieren hem aanroepen. */
export type AfmeldActie = (vorige: AfmeldStaat, formulier: FormData) => Promise<AfmeldStaat>;

/** Waar een lid na een afmelding of intrekking heen gaat. */
export const afmeldenHref = (id: string): string => `/afmelden/${id}`;
export const afgemeldHref = (id: string): string => `/afmelden/${id}/gelukt`;
export const ingetrokkenHref = (id: string): string => `/afmelden/${id}/ingetrokken`;

/** Ruimte voor een toelichting. De database kapt op 500 tekens af; het veld laat er meer niet toe. */
export const MAX_TOELICHTING = 500;

/**
 * Wat het paneel "Jouw status" aanbiedt voor één activiteit. Afmelden kan alleen voor een gepubliceerde activiteit die nog
 * niet is geweest (R15). Met een ruilbare dienst (werker, drankhaler, fotograaf) is afmelden eerst je dienst overdragen (R7,
 * twee stappen) en kun je ook alleen je dienst overdragen; BOB en eindverantwoordelijke wijzigt alleen het bestuur (R4).
 * Een afmelding intrekken kan zolang de activiteit nog niet is geweest (R9).
 */
export interface Aanbod {
  afmelden: boolean;
  /** Alleen je dienst overdragen, zonder af te melden. */
  overdragen: boolean;
  intrekken: boolean;
  /** Een korte uitleg als er geen knop is terwijl een lid er een zou verwachten. */
  hulp: string | null;
}

const NIETS: Aanbod = { afmelden: false, overdragen: false, intrekken: false, hulp: null };

/** Wie je kunt bellen als je een rol hebt die alleen het bestuur wijzigt: de eindverantwoordelijke van de activiteit (UC-003 AF-2). */
export interface Contact {
  naam: string;
  telefoon: string | null;
}

function beheerrolHulp(rollen: string[], eindverantwoordelijke: Contact | null): string {
  const basis = 'Deze rol wijzigt alleen het bestuur.';
  // De eindverantwoordelijke zelf kan niet naar zichzelf verwijzen: het contact is het bestuur.
  if (rollen.includes('eindverantwoordelijke')) {
    return `${basis} Kun je niet komen, neem dan contact op met het bestuur.`;
  }
  if (eindverantwoordelijke) {
    const nummer = eindverantwoordelijke.telefoon ? `: ${eindverantwoordelijke.telefoon}` : '';
    return `${basis} Kun je niet komen, bel dan ${eindverantwoordelijke.naam}, de eindverantwoordelijke${nummer}.`;
  }
  return `${basis} Kun je niet komen, neem dan contact op met de eindverantwoordelijke.`;
}

export function maakAanbod(
  activiteit: { status: string; eindigtOm: string },
  nu: Date,
  afgemeld: boolean,
  rollen: string[],
  eindverantwoordelijke: Contact | null = null,
): Aanbod {
  const open =
    activiteit.status === 'gepubliceerd' && new Date(activiteit.eindigtOm).getTime() > nu.getTime();
  if (!open) return NIETS;
  if (afgemeld) return { ...NIETS, intrekken: true };
  if (rollen.length === 0) return { ...NIETS, afmelden: true };
  // Eindverantwoordelijke met BOB of bonnenkassa erbij: de ruilbare dienst kun je overdragen, afmelden niet (je houdt een beheerrol).
  if (rollen.some(isRuilbaar) && rollen.some((rol) => !isRuilbaar(rol))) {
    return { ...NIETS, overdragen: true, hulp: beheerrolHulp(rollen, eindverantwoordelijke) };
  }
  if (rollen.some(isRuilbaar)) return { ...NIETS, afmelden: true, overdragen: true };
  return { ...NIETS, hulp: beheerrolHulp(rollen, eindverantwoordelijke) };
}

const MAANDEN = [
  'januari',
  'februari',
  'maart',
  'april',
  'mei',
  'juni',
  'juli',
  'augustus',
  'september',
  'oktober',
  'november',
  'december',
];

/** "21 januari, 14:32" in de tijd van Nederland, voor het moment van een afmelding of een deadline. */
export function momentTekst(iso: string): string {
  const deel = new Intl.DateTimeFormat('nl-NL', {
    timeZone: 'Europe/Amsterdam',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const waarde = (soort: string): string => deel.find((d) => d.type === soort)?.value ?? '';
  const maand = MAANDEN[Number(waarde('month')) - 1] ?? '';
  return `${waarde('day')} ${maand}, ${waarde('hour')}:${waarde('minute')}`;
}

/** Is de deadline voorbij? Op het deadline-moment zelf nog niet (R8: strikt na); zonder deadline nooit. */
export function deadlineVoorbij(deadline: string | null, nu: Date): boolean {
  return deadline !== null && nu.getTime() > new Date(deadline).getTime();
}

/** De deadline die voor dit lid geldt, en welke regel erbij hoort. */
export interface GeldendeDeadline {
  /** raad: daarna alleen als er genoeg van de Raad overblijven. aanhang: daarna niet meer zelf. */
  soort: 'raad' | 'aanhang';
  moment: string;
}

/**
 * Welke deadline voor dit lid geldt, in dezelfde volgorde als meld_af in de database: wie in de Raad zit volgt de regels van de Raad
 * (deadline met een minimum, en alleen als de Raad tot de doelgroep hoort), de aanhang heeft een eigen deadline, en voor elk ander lid
 * geldt er geen.
 */
export function geldendeDeadline(
  lid: { inRaad: boolean; inAanhang: boolean },
  activiteit: {
    afmeldDeadline: string | null;
    minAanwezigen: number | null;
    raadInDoelgroep: boolean;
    afmeldDeadlineAanhang: string | null;
  },
): GeldendeDeadline | null {
  if (lid.inRaad) {
    const geldt = activiteit.minAanwezigen !== null && activiteit.raadInDoelgroep;
    return activiteit.afmeldDeadline && geldt ? { soort: 'raad', moment: activiteit.afmeldDeadline } : null;
  }
  if (lid.inAanhang && activiteit.afmeldDeadlineAanhang)
    return { soort: 'aanhang', moment: activiteit.afmeldDeadlineAanhang };
  return null;
}

export const DEADLINE_AANHANG_TEKST =
  'De afmeld-deadline voor de aanhang is voorbij. Kun je niet komen, neem dan contact op met de eindverantwoordelijke.';

/** De regel "Afmelden" van de bevestigingspagina: wat de deadline voor jou betekent. Op het moment zelf mag je nog vrij afmelden (R8). */
export function deadlineTekst({ soort, moment }: GeldendeDeadline, nu: Date): string {
  const wanneer = momentTekst(moment);
  if (soort === 'aanhang') {
    return deadlineVoorbij(moment, nu)
      ? DEADLINE_AANHANG_TEKST
      : `Vrij tot ${wanneer}. Daarna kun je je niet meer zelf afmelden.`;
  }
  return deadlineVoorbij(moment, nu)
    ? `De deadline van ${wanneer} is voorbij. Je kunt je nog afmelden zolang er genoeg mensen overblijven.`
    : `Vrij tot ${wanneer}. Daarna alleen als er genoeg mensen overblijven.`;
}

// ===== Foutcodes in woorden =====

export interface Ondergrens {
  min: number;
  nu: number;
  na: number;
}

/** De cijfers uit de `detail` van onder_ondergrens, of niets als ze niet te lezen zijn. */
export function ondergrensUitDetail(tekst: unknown): Ondergrens | null {
  const detail = leesDetail(tekst);
  if (typeof detail !== 'object' || detail === null) return null;
  const rij = detail as Record<string, unknown>;
  const min = rij.min;
  const nu = rij.aanwezigen_nu;
  const na = rij.aanwezigen_na;
  return [min, nu, na].every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 100_000)
    ? { min: min as number, nu: nu as number, na: na as number }
    : null;
}

/** De cijfers in het adres van de pagina "Afmelden kan nu niet" (geen persoonsgegevens: alleen aantallen). */
export function ondergrensQuery(o: Ondergrens): string {
  return `min=${o.min}&nu=${o.nu}`;
}

/** Leest de cijfers terug uit het adres; ontbreken of kloppen ze niet, dan toont de pagina de tekst zonder cijfers. */
export function leesOndergrensQuery(zoek: { min?: string | string[]; nu?: string | string[] }): {
  min: number;
  nu: number;
} | null {
  const getal = (waarde: string | string[] | undefined): number | null => {
    if (typeof waarde !== 'string' || !/^\d{1,5}$/.test(waarde)) return null;
    return Number(waarde);
  };
  const min = getal(zoek.min);
  const nu = getal(zoek.nu);
  return min === null || nu === null ? null : { min, nu };
}

/** De blokkade van R8, in precies de woorden van het ontwerp (UC-003 AF-3). */
export const ONDERGRENS_TEKST =
  'Meld je bij de eindverantwoordelijke, afmelden gaat nu niet i.v.m. laag aantal aanwezigen.';

/** De uitkomst van een afmelding die niet doorgaat: een melding op de bevestigingspagina, of een andere pagina. */
export type AfmeldUitkomst =
  | { soort: 'melding'; tekst: string }
  | { soort: 'ondergrens'; ondergrens: Ondergrens | null }
  | { soort: 'afgemeld' }
  | { soort: 'eerst-ruilen' }
  | { soort: 'inloggen' };

const ALGEMEEN = 'Het afmelden is niet gelukt. Probeer het nog eens; blijft het misgaan, laat het dan weten.';

export function vertaalAfmeldfout(code: string, detail: unknown): AfmeldUitkomst {
  switch (code) {
    case 'geen_lid':
      return { soort: 'inloggen' };
    case 'al_afgemeld':
      // Dubbel geklikt of in een tweede tabblad: het staat al zo, dus gewoon het resultaat tonen.
      return { soort: 'afgemeld' };
    case 'onder_ondergrens':
      return { soort: 'ondergrens', ondergrens: ondergrensUitDetail(detail) };
    case 'deadline_aanhang':
      return {
        soort: 'melding',
        tekst: DEADLINE_AANHANG_TEKST,
      };
    case 'afmeldlimiet':
      return {
        soort: 'melding',
        tekst:
          'Je hebt je dit seizoen al 5 keer afgemeld. Meer afmelden gaat in overleg: neem contact op met de Vorst.',
      };
    case 'heeft_adminrol':
      return {
        soort: 'melding',
        tekst:
          'Deze rol wijzigt alleen het bestuur. Kun je niet komen, neem dan contact op met de eindverantwoordelijke.',
      };
    case 'heeft_ruilbare_rol':
      // Het lid heeft (intussen) een dienst: eerst overdragen. De pagina Afmelden legt de twee stappen uit.
      return { soort: 'eerst-ruilen' };
    case 'activiteit_niet_open':
      return { soort: 'melding', tekst: openTekst(leesDetail(detail)) };
    default:
      return { soort: 'melding', tekst: ALGEMEEN };
  }
}

function redenUit(detail: unknown): unknown {
  return typeof detail === 'object' && detail !== null ? (detail as Record<string, unknown>).reden : null;
}

function openTekst(detail: unknown): string {
  const reden = redenUit(detail);
  if (reden === 'afgelopen') return 'Deze activiteit is al geweest; afmelden kan niet meer.';
  if (reden === 'geannuleerd') return 'Deze activiteit is geannuleerd; afmelden hoeft niet meer.';
  return 'Deze activiteit is niet meer open voor afmeldingen.';
}

export type IntrekUitkomst =
  { soort: 'melding'; tekst: string } | { soort: 'aanwezig' } | { soort: 'inloggen' };

export function vertaalIntrekfout(code: string, detail: unknown): IntrekUitkomst {
  switch (code) {
    case 'geen_lid':
      return { soort: 'inloggen' };
    case 'niet_afgemeld':
      // Al ingetrokken (dubbel geklikt): je staat op aanwezig, en dat is wat het lid wilde.
      return { soort: 'aanwezig' };
    case 'activiteit_voorbij':
      return {
        soort: 'melding',
        tekst: 'Deze activiteit is al geweest; je afmelding kan niet meer worden ingetrokken.',
      };
    case 'activiteit_niet_open':
      return {
        soort: 'melding',
        tekst:
          redenUit(leesDetail(detail)) === 'geannuleerd'
            ? 'Deze activiteit is geannuleerd; je afmelding hoeft niet meer te worden ingetrokken.'
            : 'Deze activiteit is niet meer open.',
      };
    default:
      return {
        soort: 'melding',
        tekst: 'Het intrekken is niet gelukt. Probeer het nog eens; blijft het misgaan, laat het dan weten.',
      };
  }
}

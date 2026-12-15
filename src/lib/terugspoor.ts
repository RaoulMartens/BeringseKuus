// "← Terug naar …" gaat naar de pagina waar je vandaan kwam (wens van de bouwer, 15-12-2026), niet altijd naar dezelfde vaste pagina.
// Wie een activiteit opent vanuit Wijzigingen of vanuit Diensten en afmeldingen, komt met Terug daar weer uit, met hetzelfde filter.
//
// Het spoor is een korte stapel van de pagina's die je in dit tabblad bezocht (sessionStorage, alleen in de browser). Alleen pagina's
// waar je naar terug wilt tellen als doel: overzichten en de pagina van een activiteit of lid. Een stap in een handeling (bevestigen,
// publiceren, verwijderen, afmelden) is nooit een doel: daar terugkomen na het afronden zou een oude stap opnieuw openen. Is er geen
// bruikbare vorige pagina (eerste pagina, een link uit een mail, een stap), dan blijft de vaste terug-link van de pagina staan.
// Zuivere logica; het lezen en schrijven doet src/components/schermkader/terug.tsx.

export interface Bezoek {
  /** Pad met zoekdeel, bijvoorbeeld "/beheer/wijzigingen?soort=afmeldingen". */
  url: string;
  /** Alleen het pad. */
  pad: string;
  /** De titel van de pagina (de <h1>). */
  titel: string;
}

export interface Terug {
  href: string;
  tekst: string;
}

const MAX = 20;
const ID = '[0-9a-f-]{36}';

/** Pagina's waar Terug naartoe mag. */
const DOELEN = [
  '/',
  '/programma',
  '/programma/mijn',
  `/programma/${ID}`,
  '/mijn',
  '/agenda',
  '/beheer',
  '/beheer/verdeling',
  '/beheer/wijzigingen',
  '/beheer/leden',
  '/beheer/leden/inactief',
  `/beheer/leden/${ID}`,
  '/beheer/beheerders',
  `/beheer/activiteiten/${ID}`,
  `/beheer/activiteiten/${ID}/(afmeldingen|aanwezigheid)`,
].map((patroon) => new RegExp(`^${patroon}$`));

/** Vaste pagina's krijgen dezelfde woorden als de vaste terug-links; de rest heet naar zijn titel ("Terug naar Bonte Avond"). */
const NAAM: Record<string, string> = {
  '/': 'start',
  '/programma': 'het programma',
  '/programma/mijn': 'Mijn diensten',
  '/mijn': 'Mijn account',
  '/agenda': 'agenda',
  '/beheer': 'activiteiten',
  '/beheer/leden': 'leden',
  '/beheer/leden/inactief': 'inactieve leden',
  '/beheer/beheerders': 'beheerders',
};

export function isDoel(pad: string): boolean {
  return DOELEN.some((patroon) => patroon.test(pad));
}

function padVan(url: string): string {
  const vraag = url.indexOf('?');
  return vraag === -1 ? url : url.slice(0, vraag);
}

/**
 * Het spoor na een bezoek. Ga je naar de pagina vóór de huidige, dan is dat teruggaan: de huidige gaat eraf (zo loopt Terug nooit
 * heen en weer). Dezelfde pagina met een ander filter vervangt de bovenste. Anders komt de pagina erbij.
 */
export function werkSpoorBij(spoor: readonly Bezoek[], nu: Bezoek): Bezoek[] {
  const vorige = spoor[spoor.length - 2];
  const boven = spoor[spoor.length - 1];
  if (vorige && vorige.pad === nu.pad) return [...spoor.slice(0, -2), nu];
  if (boven && boven.pad === nu.pad) return [...spoor.slice(0, -1), nu];
  return [...spoor, nu].slice(-MAX);
}

/** Waar Terug naartoe gaat: de vorige pagina als die een doel is, anders de vaste link van de pagina. */
export function kiesTerug(spoor: readonly Bezoek[], vast: Terug): Terug {
  const vorige = spoor[spoor.length - 2];
  const huidig = spoor[spoor.length - 1];
  // Een stap op dezelfde pagina (agenda ?stap=gekopieerd) gaat terug naar die pagina zelf, zoals de vaste link zegt.
  if (huidig && padVan(vast.href) === huidig.pad) return vast;
  if (!vorige || !isDoel(vorige.pad)) return vast;
  if (vorige.pad === padVan(vast.href)) return { href: vorige.url, tekst: vast.tekst };
  const naam = NAAM[vorige.pad] ?? vorige.titel;
  return naam ? { href: vorige.url, tekst: `Terug naar ${naam}` } : vast;
}

/** Leest het spoor uit sessionStorage; wat niet klopt, telt als leeg. */
export function leesSpoor(ruw: string | null): Bezoek[] {
  if (!ruw) return [];
  try {
    const waarde: unknown = JSON.parse(ruw);
    if (!Array.isArray(waarde)) return [];
    return waarde.filter(
      (b): b is Bezoek =>
        typeof b === 'object' &&
        b !== null &&
        typeof (b as Bezoek).url === 'string' &&
        typeof (b as Bezoek).pad === 'string' &&
        typeof (b as Bezoek).titel === 'string' &&
        // Alleen een pad binnen het platform, en pad en url horen bij elkaar: nooit een link naar buiten ("//elders").
        (b as Bezoek).url.startsWith('/') &&
        !(b as Bezoek).url.startsWith('//') &&
        padVan((b as Bezoek).url) === (b as Bezoek).pad,
    );
  } catch {
    return [];
  }
}

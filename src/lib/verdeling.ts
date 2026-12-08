// "Wie is aan de beurt?" (UC-012, FO 9.2, bouwgids 8.2): per lid hoeveel diensten hij dit seizoen heeft, zodat het bestuur kan zien wie er
// nog niet is geweest en die kan invullen. Het systeem telt en laat zien; het bestuur beslist. Zuivere logica zonder netwerk en zonder
// database; de pagina en het formulier lezen de plekken en de leden.
//
// Wat telt: elke bezette werkplek (WERKDIENSTEN) van een lid bij een concept of gepubliceerde activiteit van het seizoen; de bak, de eindverantwoordelijke, de BOB
// en eten verzorgen niet (bestuur, 7-12-2026; de bak ook R23).
// Een geannuleerde activiteit telt niet mee (BG 5.4). Puur aantallen, geen weging naar zwaarte, oud papier telt mee (FO 9.2). Externe
// helpers staan er niet in (BG 9): dit overzicht is voor de leden.

import { initialen } from './wiekomter';

/**
 * Wat meetelt als dienst in "Wie is aan de beurt?" (bestuur, 7-12-2026): het werk. Niet de eindverantwoordelijke en de BOB (die hebben bijvoorbeeld bij elke
 * bestuursvergadering een plek), niet de bak en niet eten verzorgen. Werker staat erbij omdat oud papier tot nu toe met werkers is ingedeeld.
 */
export const WERKDIENSTEN: readonly string[] = [
  'tapper',
  'buffet',
  'ober',
  'bonnenkassa',
  'fotograaf',
  'drankhaler',
  'opruimer',
  'oud_papier_ophalen',
  'werker',
];

/**
 * Drankhaler en fotograaf tellen apart (bestuur, 8-12-2026): niet iedereen kan ze doen, dus ze zouden de telling van het gewone werk
 * vertekenen. Het overzicht en de keuzelijsten tonen ze naast het aantal diensten.
 */
export const APARTE_DIENSTEN: readonly string[] = ['drankhaler', 'fotograaf'];

/** Een bezette plek van een lid bij een activiteit van het seizoen. */
export interface Dienst {
  lidId: string;
  /** De rol van de plek; zonder rol telt de plek als gewone dienst. */
  rol?: string;
}

/** Hoe vaak een lid drankhaler en fotograaf was dit seizoen. */
export interface ApartAantal {
  drankhaler: number;
  fotograaf: number;
}

export interface VerdelingLid {
  id: string;
  voornaam: string;
  achternaam: string;
}

export interface VerdelingRij {
  lidId: string;
  naam: string;
  initialen: string;
  /** Gewone diensten, zonder drankhaler en fotograaf. */
  aantal: number;
  drankhaler: number;
  fotograaf: number;
}

export interface Verdeling {
  /** Alle leden, de minste diensten eerst; gelijk op alfabet. */
  rijen: VerdelingRij[];
  /** Hoeveel leden nog geen dienst hebben. */
  nogNiet: number;
}

/** Hoe donker het bolletje is: gestippeld bij geen dienst, licht bij één of twee, donker bij drie of meer. */
export type Trap = 'geen' | 'weinig' | 'veel';

export function trapVan(aantal: number): Trap {
  return aantal === 0 ? 'geen' : aantal < 3 ? 'weinig' : 'veel';
}

/** "nog geen dienst dit seizoen", "1 dienst dit seizoen", "3 diensten dit seizoen". */
export function dienstenTekst(aantal: number): string {
  if (aantal === 0) return 'nog geen dienst dit seizoen';
  return `${aantal} ${aantal === 1 ? 'dienst' : 'diensten'} dit seizoen`;
}

/** Het aantal gewone diensten per lid (zonder drankhaler en fotograaf), uit de bezette plekken van het seizoen. */
export function telDiensten(diensten: readonly Dienst[]): Map<string, number> {
  const telling = new Map<string, number>();
  for (const dienst of diensten) {
    if (dienst.rol && APARTE_DIENSTEN.includes(dienst.rol)) continue;
    telling.set(dienst.lidId, (telling.get(dienst.lidId) ?? 0) + 1);
  }
  return telling;
}

/** Hoe vaak elk lid drankhaler en fotograaf was. */
export function telApart(diensten: readonly Dienst[]): Map<string, ApartAantal> {
  const telling = new Map<string, ApartAantal>();
  for (const dienst of diensten) {
    if (dienst.rol !== 'drankhaler' && dienst.rol !== 'fotograaf') continue;
    const aantal = telling.get(dienst.lidId) ?? { drankhaler: 0, fotograaf: 0 };
    aantal[dienst.rol] += 1;
    telling.set(dienst.lidId, aantal);
  }
  return telling;
}

/** "2× drankhaler · 1× fotograaf", of niets als het lid geen van beide was. */
export function apartTekst(aantal: ApartAantal): string {
  const delen: string[] = [];
  if (aantal.drankhaler > 0) delen.push(`${aantal.drankhaler}× drankhaler`);
  if (aantal.fotograaf > 0) delen.push(`${aantal.fotograaf}× fotograaf`);
  return delen.join(' · ');
}

export function maakVerdeling(leden: readonly VerdelingLid[], diensten: readonly Dienst[]): Verdeling {
  const telling = telDiensten(diensten);
  const apart = telApart(diensten);
  const rijen = leden
    .map((lid): VerdelingRij => ({
      lidId: lid.id,
      naam: `${lid.voornaam} ${lid.achternaam}`,
      initialen: initialen(lid.voornaam, lid.achternaam),
      aantal: telling.get(lid.id) ?? 0,
      drankhaler: apart.get(lid.id)?.drankhaler ?? 0,
      fotograaf: apart.get(lid.id)?.fotograaf ?? 0,
    }))
    .sort((a, b) => a.aantal - b.aantal || a.naam.localeCompare(b.naam, 'nl'));
  return { rijen, nogNiet: rijen.filter((rij) => rij.aantal === 0).length };
}

// ===== Externe bijeenkomsten van het bestuur (bestuur, 7-12-2026) =====
//
// Bestuursleden wonen per seizoen minimaal 3 externe bijeenkomsten bij (recepties, P&M Liedjesfestival, Machtsoverdracht). Een
// bijeenkomst is een activiteit met de vlag `extern`. Het systeem telt en laat zien; het blokkeert niets: afmelden blijft vrij.

export const MIN_EXTERNE_BIJEENKOMSTEN = 3;

/** Een gepubliceerde externe bijeenkomst van het seizoen. */
export interface ExterneBijeenkomst {
  id: string;
  /** JJJJ-MM-DD. */
  datum: string;
}

export interface ExterneAfmelding {
  lidId: string;
  activiteitId: string;
}

export interface ExternRij {
  lidId: string;
  naam: string;
  initialen: string;
  /** Bijeenkomsten die voorbij zijn en waarvoor het lid zich niet afmeldde. */
  bijgewoond: number;
  /** Bijeenkomsten die nog komen en waarvoor het lid niet is afgemeld. */
  nogTeGaan: number;
  /** Het minimum is gehaald. */
  klaar: boolean;
}

/**
 * Per bestuurslid hoeveel externe bijeenkomsten hij heeft bijgewoond: de bijeenkomsten van vóór `vandaag` waarvoor hij zich niet
 * afmeldde. Wie er nog het minst heeft, staat vooraan; gelijk op alfabet.
 */
export function maakExternOverzicht(
  bestuur: readonly VerdelingLid[],
  bijeenkomsten: readonly ExterneBijeenkomst[],
  afmeldingen: readonly ExterneAfmelding[],
  vandaag: string,
): ExternRij[] {
  const afgemeld = new Set(afmeldingen.map((afmelding) => `${afmelding.lidId}|${afmelding.activiteitId}`));
  return bestuur
    .map((lid): ExternRij => {
      const komt = bijeenkomsten.filter((bijeenkomst) => !afgemeld.has(`${lid.id}|${bijeenkomst.id}`));
      const bijgewoond = komt.filter((bijeenkomst) => bijeenkomst.datum < vandaag).length;
      return {
        lidId: lid.id,
        naam: `${lid.voornaam} ${lid.achternaam}`,
        initialen: initialen(lid.voornaam, lid.achternaam),
        bijgewoond,
        nogTeGaan: komt.length - bijgewoond,
        klaar: bijgewoond >= MIN_EXTERNE_BIJEENKOMSTEN,
      };
    })
    .sort((a, b) => a.bijgewoond - b.bijgewoond || a.naam.localeCompare(b.naam, 'nl'));
}

/** "1 van 3 bijgewoond, nog 2 gepland", "3 van 3 bijgewoond". */
export function externTekst(rij: Pick<ExternRij, 'bijgewoond' | 'nogTeGaan'>): string {
  const basis = `${Math.min(rij.bijgewoond, MIN_EXTERNE_BIJEENKOMSTEN)} van ${MIN_EXTERNE_BIJEENKOMSTEN} bijgewoond`;
  return rij.nogTeGaan > 0 && rij.bijgewoond < MIN_EXTERNE_BIJEENKOMSTEN
    ? `${basis}, nog ${rij.nogTeGaan} gepland`
    : basis;
}

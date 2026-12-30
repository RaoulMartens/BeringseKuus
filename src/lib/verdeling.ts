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

/** Een bezette plek van een lid bij een activiteit van het seizoen. */
export interface Dienst {
  lidId: string;
  /** De rol van de plek, voor de uitsplitsing naar drankhaler en fotograaf. */
  rol?: string;
  /** De datum van de activiteit (JJJJ-MM-DD), voor de laatste en volgende dienst in "Diensten en afmeldingen". */
  datum?: string;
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
  /** Alle werkdiensten, ook drankhaler en fotograaf. */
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

/**
 * Het aantal diensten per lid, uit de bezette plekken van het seizoen. Drankhaler en fotograaf tellen mee (30-12-2026): anders staat iemand
 * met vier keer drankhaler op 0 terwijl het totaal en de volgende dienst hem wel meetellen. `telApart` geeft de uitsplitsing.
 */
export function telDiensten(diensten: readonly Dienst[]): Map<string, number> {
  const telling = new Map<string, number>();
  for (const dienst of diensten) {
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
  /** Voor hoeveel externe bijeenkomsten van het seizoen het lid zich afmeldde (voorbij of nog te komen). */
  afgemeld: number;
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
        afgemeld: bijeenkomsten.length - komt.length,
      };
    })
    .sort((a, b) => a.bijgewoond - b.bijgewoond || a.naam.localeCompare(b.naam, 'nl'));
}

/** De stand van één bestuurslid: "1 van 3" (meer dan 3 telt als 3, het minimum is gehaald). */
export function externStand(rij: Pick<ExternRij, 'bijgewoond'>): string {
  return `${Math.min(rij.bijgewoond, MIN_EXTERNE_BIJEENKOMSTEN)} van ${MIN_EXTERNE_BIJEENKOMSTEN}`;
}

/** Wat voor iedereen geldt, één keer boven de lijst: "Minimaal 3 per seizoen. 3 geweest, nog 4 gepland." */
export function externSamenvatting(bijeenkomsten: readonly ExterneBijeenkomst[], vandaag: string): string {
  const geweest = bijeenkomsten.filter((bijeenkomst) => bijeenkomst.datum < vandaag).length;
  const gepland = bijeenkomsten.length - geweest;
  const delen = [
    ...(geweest > 0 ? [`${geweest} geweest`] : []),
    ...(gepland > 0 ? [`${geweest > 0 ? 'nog ' : 'Nog '}${gepland} gepland`] : []),
  ];
  const stand = delen.join(', ');
  return `Minimaal ${MIN_EXTERNE_BIJEENKOMSTEN} per seizoen.${stand ? ` ${stand.charAt(0).toUpperCase()}${stand.slice(1)}.` : ''}`;
}

// ===== Diensten en afmeldingen (bestuur, 10-12-2026) =====
//
// Eén tabel voor het indelen: per lid de groep, het aantal diensten, hoe vaak hij zich afmeldde en de laatste en volgende dienst. Het
// vervangt het raster "Wie is aan de beurt?" en de lijst "Afmeldingen per lid". Het systeem telt en laat zien; het bestuur beslist.

export interface IndeelLid extends VerdelingLid {
  groepen: string[];
}

export interface IndeelRij {
  lidId: string;
  naam: string;
  groepen: string[];
  /** Alle werkdiensten, ook drankhaler en fotograaf (de uitsplitsing staat eronder). */
  diensten: number;
  drankhaler: number;
  fotograaf: number;
  /** Afmeldingen voor gepubliceerde activiteiten van het seizoen. */
  afgemeld: number;
  /** De laatste dienst vóór vandaag en de eerste vanaf vandaag (JJJJ-MM-DD), elke werkdienst telt; null als die er niet is. */
  laatste: string | null;
  volgende: string | null;
}

/** Per lid één rij, de minste diensten eerst, gelijk op naam (zoals de groep "Nog niet aan de beurt" in de keuzelijst). */
export function maakIndeeltabel(
  leden: readonly IndeelLid[],
  diensten: readonly Dienst[],
  afgemeld: ReadonlyMap<string, number>,
  vandaag: string,
): IndeelRij[] {
  const telling = telDiensten(diensten);
  const apart = telApart(diensten);
  const laatste = new Map<string, string>();
  const volgende = new Map<string, string>();
  for (const dienst of diensten) {
    if (!dienst.datum) continue;
    if (dienst.datum < vandaag) {
      if ((laatste.get(dienst.lidId) ?? '') < dienst.datum) laatste.set(dienst.lidId, dienst.datum);
    } else {
      const huidig = volgende.get(dienst.lidId);
      if (!huidig || dienst.datum < huidig) volgende.set(dienst.lidId, dienst.datum);
    }
  }
  return leden
    .map((lid): IndeelRij => ({
      lidId: lid.id,
      naam: `${lid.voornaam} ${lid.achternaam}`,
      groepen: lid.groepen,
      diensten: telling.get(lid.id) ?? 0,
      drankhaler: apart.get(lid.id)?.drankhaler ?? 0,
      fotograaf: apart.get(lid.id)?.fotograaf ?? 0,
      afgemeld: afgemeld.get(lid.id) ?? 0,
      laatste: laatste.get(lid.id) ?? null,
      volgende: volgende.get(lid.id) ?? null,
    }))
    .sort((a, b) => a.diensten - b.diensten || a.naam.localeCompare(b.naam, 'nl'));
}

export type IndeelKolom = 'naam' | 'groep' | 'diensten' | 'afgemeld' | 'laatste' | 'volgende';

/** De rijen gesorteerd op een kolom. Een lege datum staat altijd achteraan, welke kant je ook op sorteert; gelijk gaat op naam. */
export function sorteerIndeeltabel(
  rijen: readonly IndeelRij[],
  kolom: IndeelKolom,
  oplopend: boolean,
): IndeelRij[] {
  const naam = (a: IndeelRij, b: IndeelRij) => a.naam.localeCompare(b.naam, 'nl');
  const richting = oplopend ? 1 : -1;
  return [...rijen].sort((a, b) => {
    switch (kolom) {
      case 'naam':
        return richting * naam(a, b);
      case 'groep':
        return richting * a.groepen.join(', ').localeCompare(b.groepen.join(', '), 'nl') || naam(a, b);
      case 'diensten':
      case 'afgemeld':
        return richting * (a[kolom] - b[kolom]) || naam(a, b);
      case 'laatste':
      case 'volgende': {
        const x = a[kolom];
        const y = b[kolom];
        if (x === y) return naam(a, b);
        if (x === null) return 1;
        if (y === null) return -1;
        return richting * x.localeCompare(y);
      }
    }
  });
}

// ===== Eén lid: wat er achter de getallen zit (30-12-2026) =====

/** Een plek of afmelding van een lid bij een activiteit, voor de kaart van het seizoen op de ledenpagina. */
export interface LidActiviteit {
  activiteitId: string;
  naam: string;
  /** JJJJ-MM-DD. */
  datum: string;
  status: 'concept' | 'gepubliceerd';
}

export interface LidPlek extends LidActiviteit {
  rol: string;
}

export interface Seizoensoverzicht {
  /** Het aantal diensten, gelijk aan de kolom Diensten in de tabel. */
  aantal: number;
  /** Diensten vanaf vandaag, de eerste bovenaan. */
  komend: LidPlek[];
  /** Diensten van vóór vandaag, de laatste bovenaan. */
  geweest: LidPlek[];
  /** Komende plekken die niet als dienst van dit seizoen tellen (BOB, eindverantwoordelijke, de bak, eten verzorgen, een volgend seizoen). */
  overig: LidPlek[];
  afgemeld: LidActiviteit[];
}

/**
 * De diensten en afmeldingen van één lid. `diensten` zijn de werkdiensten van het seizoen (dezelfde regels als de tabel), `komendePlekken`
 * alle komende plekken van het lid: wat daarvan niet meetelt staat apart, zodat het niet verdwijnt en de telling klopt.
 */
export function maakSeizoensoverzicht(
  diensten: readonly LidPlek[],
  komendePlekken: readonly LidPlek[],
  afgemeld: readonly LidActiviteit[],
  vandaag: string,
): Seizoensoverzicht {
  const opDatum = (a: LidActiviteit, b: LidActiviteit) =>
    a.datum.localeCompare(b.datum) || a.naam.localeCompare(b.naam, 'nl');
  const sleutel = (plek: LidPlek) => `${plek.activiteitId}|${plek.rol}`;
  const geteld = new Set(diensten.map(sleutel));
  return {
    aantal: diensten.length,
    komend: diensten.filter((plek) => plek.datum >= vandaag).sort(opDatum),
    geweest: diensten.filter((plek) => plek.datum < vandaag).sort((a, b) => opDatum(b, a)),
    overig: komendePlekken.filter((plek) => !geteld.has(sleutel(plek))).sort(opDatum),
    afgemeld: [...afgemeld].sort(opDatum),
  };
}

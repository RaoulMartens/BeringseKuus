// Het oud papier-schema importeren (bestuur, 7-12-2026): het Excel-bestand lezen en de uitkomst van de controle in woorden. Het bestand is een rooster: rij 2 heeft het jaar in kolom A en
// vanaf kolom C de datums ("za 7 feb", "vr 31jul"); vanaf rij 4 staat per persoon de voornaam in kolom A, de achternaam in kolom B en een x onder de datum waarop die persoon aan de beurt is.
// Zuivere logica zonder database; de regels (naam zoeken, externe helper, activiteit aanmaken) staan in de database (migratie 20261207120000, oud_papier_schema_importeren).

import type { Cel } from '@/lib/xlsx';

export const MAX_SCHEMAREGELS = 500;

export interface SchemaRegel {
  /** Het rijnummer in het bestand, zodat een regel te vinden is. */
  regel: number;
  /** ISO-datum, "2026-12-05". */
  datum: string;
  voornaam: string;
  achternaam: string;
}

/** Wat in de kop van het rooster staat: "Ophalen Oud papier Aanvang 9.00 uur bij Kesselke (Van der Linden)". */
export interface SchemaStandaard {
  /** "09:00", of null als de kop geen tijd noemt. */
  starttijd: string | null;
  locatie: string | null;
}

export interface SchemaFout {
  code: 'geen_datums' | 'geen_regels' | 'te_veel_regels';
}

const MAANDEN: Record<string, number> = {
  jan: 1,
  januari: 1,
  feb: 2,
  febr: 2,
  februari: 2,
  mrt: 3,
  maart: 3,
  apr: 4,
  april: 4,
  mei: 5,
  jun: 6,
  juni: 6,
  jul: 7,
  juli: 7,
  aug: 8,
  augustus: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function tekst(cel: Cel | undefined): string {
  if (cel === null || cel === undefined) return '';
  return String(cel).replace(/\s+/g, ' ').trim();
}

function tweecijferig(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Een kop als "za 7 feb", "vr 31jul" of "za 4 apr " als dag en maand; het jaar zit er niet in. null als het geen datum is. Een weekdag ervoor mag, een punt achter de maand ook.
 */
export function leesKop(cel: Cel | undefined): { dag: number; maand: number } | null {
  const m = /(\d{1,2})\s*([a-z]+)\.?\s*$/i.exec(tekst(cel).toLowerCase());
  if (!m) return null;
  const dag = Number.parseInt(m[1] ?? '', 10);
  const maand = MAANDEN[m[2] ?? ''];
  if (!maand || dag < 1 || dag > 31) return null;
  return { dag, maand };
}

/** De starttijd en locatie uit de kop boven de datums (rij 1 of 2), als daar "Aanvang 9.00 uur bij Kesselke" staat. */
export function leesStandaard(rijen: Cel[][]): SchemaStandaard {
  for (const rij of rijen.slice(0, 2)) {
    for (const cel of rij) {
      const m = /aanvang\s+(\d{1,2})[.:](\d{2})\s*uur(?:\s+bij\s+(.+))?$/i.exec(tekst(cel));
      if (!m) continue;
      const uur = Number.parseInt(m[1] ?? '', 10);
      const minuut = Number.parseInt(m[2] ?? '', 10);
      const geldig = uur >= 0 && uur < 24 && minuut >= 0 && minuut < 60;
      const locatie = (m[3] ?? '').trim();
      return {
        starttijd: geldig ? `${tweecijferig(uur)}:${tweecijferig(minuut)}` : null,
        locatie: locatie !== '' && locatie.length <= 200 ? locatie : null,
      };
    }
  }
  return { starttijd: null, locatie: null };
}

/**
 * De regels uit het eerste tabblad dat je geeft. Het jaar staat in A2 (bij een tabblad zonder jaar het jaar van `nu`); loopt de volgorde van de maanden terug (december, daarna januari),
 * dan is het volgende jaar begonnen. Een persoon met een x onder een datum geeft één regel. Lege rijen, rijen zonder naam en kolommen zonder datum tellen niet mee.
 */
export function leesSchema(
  rijen: Cel[][],
  nu: Date,
): { regels: SchemaRegel[]; datums: string[]; standaard: SchemaStandaard } | SchemaFout {
  const kop = rijen[1] ?? [];
  const jaarCel = Number.parseInt(tekst(kop[0]), 10);
  let jaar = Number.isFinite(jaarCel) && jaarCel > 2000 && jaarCel < 2100 ? jaarCel : nu.getFullYear();

  const kolommen = new Map<number, string>();
  let vorigeMaand = 0;
  kop.forEach((cel, i) => {
    if (i < 2) return;
    const d = leesKop(cel);
    if (!d) return;
    if (d.maand < vorigeMaand) jaar += 1;
    vorigeMaand = d.maand;
    kolommen.set(i, `${jaar}-${tweecijferig(d.maand)}-${tweecijferig(d.dag)}`);
  });
  if (kolommen.size === 0) return { code: 'geen_datums' };

  const regels: SchemaRegel[] = [];
  rijen.slice(3).forEach((rij, i) => {
    const voornaam = tekst(rij[0]);
    const achternaam = tekst(rij[1]);
    if (voornaam === '' && achternaam === '') return;
    for (const [kolom, datum] of kolommen) {
      if (tekst(rij[kolom]).toLowerCase() === 'x') regels.push({ regel: i + 4, datum, voornaam, achternaam });
    }
  });
  if (regels.length === 0) return { code: 'geen_regels' };
  if (regels.length > MAX_SCHEMAREGELS) return { code: 'te_veel_regels' };
  return { regels, datums: [...new Set(kolommen.values())], standaard: leesStandaard(rijen) };
}

export function isSchemaFout(u: { regels: SchemaRegel[] } | SchemaFout): u is SchemaFout {
  return 'code' in u;
}

export function vertaalSchemafout(fout: SchemaFout): string {
  switch (fout.code) {
    case 'geen_datums':
      return 'Ik vind geen datums in de tweede rij. De datums staan vanaf kolom C, bijvoorbeeld “za 7 feb”, met het jaar in cel A2. Is het het goede tabblad? Het laatste tabblad wordt gelezen.';
    case 'geen_regels':
      return 'Ik vind geen namen met een x onder een datum. De voornaam staat in kolom A, de achternaam in kolom B, vanaf rij 4.';
    case 'te_veel_regels':
      return `Er staan meer dan ${MAX_SCHEMAREGELS} regels in dit bestand. Splits het in twee bestanden.`;
  }
}

// ===== De uitkomst van de controle =====

export type SchemaStatus = 'toevoegen' | 'nieuwe_helper' | 'al_ingedeeld' | 'dubbel' | 'verleden' | 'fout';

export interface SchemaUitkomst {
  regel: number;
  status: SchemaStatus;
  datum: string | null;
  voornaam: string;
  achternaam: string;
}

export interface SchemaControle {
  regels: SchemaUitkomst[];
  toevoegen: number;
  nieuweHelpers: string[];
  overgeslagen: number;
  fouten: number;
}

const STATUSSEN: readonly string[] = [
  'toevoegen',
  'nieuwe_helper',
  'al_ingedeeld',
  'dubbel',
  'verleden',
  'fout',
];

/** Leest het antwoord van oud_papier_schema_importeren; null als het niet de verwachte vorm heeft. */
export function leesSchemaControle(json: unknown): SchemaControle | null {
  if (typeof json !== 'object' || json === null || !('regels' in json) || !Array.isArray(json.regels))
    return null;
  const regels: SchemaUitkomst[] = [];
  for (const r of json.regels as unknown[]) {
    if (typeof r !== 'object' || r === null) return null;
    const x = r as Record<string, unknown>;
    if (typeof x.regel !== 'number' || typeof x.status !== 'string' || !STATUSSEN.includes(x.status))
      return null;
    regels.push({
      regel: x.regel,
      status: x.status as SchemaStatus,
      datum: typeof x.datum === 'string' ? x.datum : null,
      voornaam: typeof x.voornaam === 'string' ? x.voornaam : '',
      achternaam: typeof x.achternaam === 'string' ? x.achternaam : '',
    });
  }
  const naam = (r: SchemaUitkomst) => `${r.voornaam} ${r.achternaam}`.trim();
  return {
    regels,
    toevoegen: regels.filter((r) => r.status === 'toevoegen' || r.status === 'nieuwe_helper').length,
    nieuweHelpers: [...new Set(regels.filter((r) => r.status === 'nieuwe_helper').map(naam))],
    overgeslagen: regels.filter(
      (r) => r.status !== 'toevoegen' && r.status !== 'nieuwe_helper' && r.status !== 'fout',
    ).length,
    fouten: regels.filter((r) => r.status === 'fout').length,
  };
}

export const STATUS_TEKST: Record<SchemaStatus, string> = {
  toevoegen: 'wordt ingedeeld',
  nieuwe_helper: 'is geen lid: wordt een externe helper',
  al_ingedeeld: 'staat al bij die dag',
  dubbel: 'staat twee keer in het bestand',
  verleden: 'die dag is al geweest',
  fout: 'klopt niet (datum of naam ontbreekt)',
};

/** "za 5 december", voor een ISO-datum. */
export function schemaDatumTekst(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return new Intl.DateTimeFormat('nl-NL', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(d);
}

// ===== Lege plekken aanvullen =====

export interface AanvulVoorstel {
  datum: string;
  activiteitId: string;
  naam: string;
}

export interface Aanvullen {
  /** Hoeveel plekken er zijn (voorgesteld) of waren (na het aanvullen) gevuld. */
  aantal: number;
  /** Plekken waar geen lid voor past; die blijven leeg. */
  zonderLid: number;
  /** Kale concepten die tijden, locatie, doelgroep en plekken van een volledige dag krijgen. */
  gegevens: number;
  regels: AanvulVoorstel[];
}

/** Leest het antwoord van oud_papier_aanvullen; null als het niet de verwachte vorm heeft. */
export function leesAanvullen(json: unknown): Aanvullen | null {
  if (typeof json !== 'object' || json === null) return null;
  const x = json as Record<string, unknown>;
  if (
    !Array.isArray(x.regels) ||
    typeof x.aantal !== 'number' ||
    typeof x.zonder_lid !== 'number' ||
    typeof x.gegevens !== 'number'
  )
    return null;
  const regels: AanvulVoorstel[] = [];
  for (const r of x.regels as unknown[]) {
    if (typeof r !== 'object' || r === null) return null;
    const y = r as Record<string, unknown>;
    if (typeof y.datum !== 'string' || typeof y.activiteit_id !== 'string' || typeof y.naam !== 'string')
      return null;
    regels.push({ datum: y.datum, activiteitId: y.activiteit_id, naam: y.naam });
  }
  return { aantal: x.aantal, zonderLid: x.zonder_lid, gegevens: x.gegevens, regels };
}

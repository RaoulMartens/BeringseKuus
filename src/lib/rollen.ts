// De rollen op één plek: hoe ze heten in een kop, in een zin en in een telling. De rollen staan in de tabel roltypen
// (BA-6). Voor de vaste rollen staan hier de woorden met de goede meervouden. Komt er later in roltypen een rol bij die hier
// nog niet staat, dan krijgt die zijn code als naam en een telling in plekken ("2 garderobe-plekken"), in plaats van niets.
// Alles hier is zuivere logica zonder database.

interface Woorden {
  /** De kop boven de plekken en het label in de rolbezetting: "Tapper". */
  label: string;
  /** In een zin: "1 tapper indelen". */
  een: string;
  /** "2 tappers indelen". */
  meer: string;
  /** Wat er leeg is: "1 tapper-plek". */
  plek: string;
  plekken: string;
  /** Hoe de rol in een zin over jou staat als hij geen persoon is: "bij het buffet". Zonder is het "als tapper". */
  bij?: string;
}

const VAST: Record<string, Woorden> = {
  eindverantwoordelijke: {
    label: 'Eindverantwoordelijke',
    een: 'eindverantwoordelijke',
    meer: 'eindverantwoordelijken',
    plek: 'eindverantwoordelijke-plek',
    plekken: 'eindverantwoordelijke-plekken',
  },
  bob: { label: 'BOB', een: 'BOB', meer: "BOB's", plek: 'BOB-plek', plekken: 'BOB-plekken' },
  tapper: { label: 'Tapper', een: 'tapper', meer: 'tappers', plek: 'tapper-plek', plekken: 'tapper-plekken' },
  buffet: {
    label: 'Buffet',
    een: 'buffet-plek',
    meer: 'buffet-plekken',
    plek: 'buffet-plek',
    plekken: 'buffet-plekken',
    bij: 'bij het buffet',
  },
  ober: { label: 'Ober', een: 'ober', meer: 'obers', plek: 'ober-plek', plekken: 'ober-plekken' },
  bonnenkassa: {
    label: 'Bonnenkassa',
    een: 'bonnenkassa-plek',
    meer: 'bonnenkassa-plekken',
    plek: 'bonnenkassa-plek',
    plekken: 'bonnenkassa-plekken',
    bij: 'bij de bonnenkassa',
  },
  werker: { label: 'Werker', een: 'werker', meer: 'werkers', plek: 'werker-plek', plekken: 'werker-plekken' },
  opruimer: {
    label: 'Opruimer',
    een: 'opruimer',
    meer: 'opruimers',
    plek: 'opruimer-plek',
    plekken: 'opruimer-plekken',
  },
  oud_papier_ophalen: {
    label: 'Oud papier ophalen',
    een: 'plek voor oud papier ophalen',
    meer: 'plekken voor oud papier ophalen',
    plek: 'plek voor oud papier ophalen',
    plekken: 'plekken voor oud papier ophalen',
    bij: 'voor oud papier ophalen',
  },
  eten_verzorgen: {
    label: 'Eten verzorgen',
    een: 'plek voor eten verzorgen',
    meer: 'plekken voor eten verzorgen',
    plek: 'plek voor eten verzorgen',
    plekken: 'plekken voor eten verzorgen',
    bij: 'voor eten verzorgen',
  },
  drankhaler: {
    label: 'Drankhaler',
    een: 'drankhaler',
    meer: 'drankhalers',
    plek: 'drankhaler-plek',
    plekken: 'drankhaler-plekken',
  },
  fotograaf: {
    label: 'Fotograaf',
    een: 'fotograaf',
    meer: 'fotografen',
    plek: 'fotograaf-plek',
    plekken: 'fotograaf-plekken',
  },
};

/** De volgorde op het scherm van een lid: de eindverantwoordelijke en de BOB eerst, dan het werk, een eigen rol daarna. */
const VOLGORDE = Object.keys(VAST);

/** De rollen die alleen het bestuur wijzigt: een lid kan ze niet overdragen (R4). */
const NIET_RUILBAAR: readonly string[] = ['eindverantwoordelijke', 'bob', 'bak'];

function woorden(code: string): Woorden {
  const vast = VAST[code];
  if (vast) return vast;
  const klein = code.toLowerCase();
  return {
    label: code,
    een: `${klein}-plek`,
    meer: `${klein}-plekken`,
    plek: `${klein}-plek`,
    plekken: `${klein}-plekken`,
    bij: `voor ${klein}`,
  };
}

/** "Tapper", "BOB"; bij een eigen rol de naam zoals de beheerder hem intypte. */
export function rolLabel(code: string): string {
  return woorden(code).label;
}

/** De rol in een zin: "tapper", "BOB". */
export function rolInZin(code: string): string {
  const label = rolLabel(code);
  return label === 'BOB' ? label : label.toLowerCase();
}

/**
 * Wat je bij een activiteit doet, achter "je staat op aanwezig" of "je dienst": "als tapper", "bij het buffet", "voor oud papier
 * ophalen", en bij meer rollen "als eindverantwoordelijke en BOB".
 */
export function rolBij(...codes: string[]): string {
  const personen = codes.filter((code) => !woorden(code).bij).map(rolInZin);
  const andere = codes.flatMap((code) => woorden(code).bij ?? []);
  return [...(personen.length > 0 ? [`als ${personen.join(' en ')}`] : []), ...andere].join(' en ');
}

/** "1 tapper", "2 tappers", "2 garderobe-plekken": voor een taak ("… indelen"). */
export function rolAantal(code: string, aantal: number): string {
  const w = woorden(code);
  return `${aantal} ${aantal === 1 ? w.een : w.meer}`;
}

/** "1 tapper-plek", "2 BOB-plekken": wat er nog leeg is. */
export function plekAantal(code: string, aantal: number): string {
  const w = woorden(code);
  return `${aantal} ${aantal === 1 ? w.plek : w.plekken}`;
}

/** Eén lege plek van deze rol: "tapper-plek", "plek voor oud papier ophalen". */
export function plekWoord(code: string): string {
  return woorden(code).plek;
}

/** Kan een lid deze dienst zelf overdragen (R4)? Dit spiegelt roltypen.ruilbaar_door_lid; de database blijft leidend. */
export function isRuilbaar(code: string): boolean {
  return code !== '' && !NIET_RUILBAAR.includes(code);
}

/** Sorteert rollen zoals een lid ze ziet: de vaste in hun volgorde, een eigen rol daarna op naam. */
export function vergelijkRollen(a: string, b: string): number {
  const ia = VOLGORDE.indexOf(a);
  const ib = VOLGORDE.indexOf(b);
  if (ia !== -1 || ib !== -1) return (ia === -1 ? VOLGORDE.length : ia) - (ib === -1 ? VOLGORDE.length : ib);
  return a.localeCompare(b, 'nl');
}

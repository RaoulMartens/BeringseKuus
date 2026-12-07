'use server';

// Het oud papier-schema importeren (bestuur): de controle (proef, schrijft niets) en het indelen zelf (alles of niets). De regels komen uit de browser (het Excel-bestand blijft daar); de
// database zoekt de namen, maakt ontbrekende dagen en externe helpers aan en deelt in (oud_papier_schema_importeren). In het log staat alleen de soort fout, nooit de namen.

import { redirect } from 'next/navigation';
import { z } from 'zod';

import { eisBeheer } from '@/lib/beheer';
import { leesAanvullen, leesSchemaControle, type SchemaControle } from '@/lib/oudpapierimport';
import type { Json } from '@/lib/supabase/database.types';
import { maakSupabase } from '@/lib/supabase/server';

const REGEL = z
  .object({
    regel: z.number().int().min(1).max(100_000),
    datum: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    voornaam: z.string().max(300),
    achternaam: z.string().max(300),
  })
  .strict();
const REGELS = z.array(REGEL).min(1).max(500);
const STANDAARD = z
  .object({
    starttijd: z
      .string()
      .regex(/^\d{2}:\d{2}$/)
      .nullable(),
    locatie: z.string().max(200).nullable(),
  })
  .strict();

export interface SchemaControleStaat {
  controle: SchemaControle | null;
  melding: string | null;
}

const ALGEMEEN = 'Het is niet gelukt. Probeer het nog eens; blijft het misgaan, laat het dan weten.';

/** De proef: wat zou er gebeuren met deze regels? Schrijft niets. */
export async function controleerSchema(regels: unknown): Promise<SchemaControleStaat> {
  await eisBeheer();
  const gelezen = REGELS.safeParse(regels);
  if (!gelezen.success) return { controle: null, melding: ALGEMEEN };

  const { data, error } = await (
    await maakSupabase()
  ).rpc('oud_papier_schema_importeren', {
    p_regels: gelezen.data as unknown as Json,
    p_proef: true,
  });
  if (error) {
    console.error(`schema niet gecontroleerd: ${error.code ?? error.message}`);
    if (error.code === 'BK001' && error.message === 'geen_admin') redirect('/beheer');
    return { controle: null, melding: ALGEMEEN };
  }
  const controle = leesSchemaControle(data);
  return controle ? { controle, melding: null } : { controle: null, melding: ALGEMEEN };
}

export interface SchemaStaat {
  melding: string | null;
}

/** De knop "Indelen": alles of niets. Een fout laat de beheerder op het controlescherm. */
export async function deelSchemaIn(_vorige: SchemaStaat, formulier: FormData): Promise<SchemaStaat> {
  await eisBeheer();
  let ruw: unknown;
  try {
    ruw = JSON.parse(String(formulier.get('regels')));
  } catch {
    return { melding: ALGEMEEN };
  }
  const gelezen = REGELS.safeParse(ruw);
  if (!gelezen.success) return { melding: ALGEMEEN };

  const { data, error } = await (
    await maakSupabase()
  ).rpc('oud_papier_schema_importeren', {
    p_regels: gelezen.data as unknown as Json,
    p_proef: false,
  });
  if (error) {
    console.error(`schema niet ingedeeld: ${error.code ?? error.message}`);
    if (error.code === 'BK001' && error.message === 'geen_admin') redirect('/beheer');
    if (error.code === 'BK001' && error.message === 'import_fout') {
      return { melding: 'Er staat een regel in het bestand die niet klopt. Er is niemand ingedeeld.' };
    }
    return { melding: ALGEMEEN };
  }
  const controle = leesSchemaControle(data);

  // De starttijd en locatie uit de kop van het rooster bij de concepten die die nog missen. Mislukt dit, dan staat de indeling er al: dat is te herstellen op het scherm van de activiteit.
  let standaard: unknown = null;
  try {
    standaard = JSON.parse(String(formulier.get('standaard') ?? 'null'));
  } catch {
    standaard = null;
  }
  const gelezenStandaard = STANDAARD.safeParse(standaard);
  if (gelezenStandaard.success && (gelezenStandaard.data.starttijd || gelezenStandaard.data.locatie)) {
    const { error: standaardFout } = await (
      await maakSupabase()
    ).rpc('oud_papier_standaard_zetten', {
      p_starttijd: gelezenStandaard.data.starttijd ?? undefined,
      p_locatie: gelezenStandaard.data.locatie ?? undefined,
    });
    if (standaardFout) console.error(`standaard niet gezet: ${standaardFout.code ?? standaardFout.message}`);
  }
  redirect(`/beheer?schemaingedeeld=${Math.max(controle?.toevoegen ?? 0, 0)}`);
}

const AANVULLEN = '/beheer/activiteiten/bulk/oud-papier/aanvullen';

/** De knop "Aanvullen": de lege plekken van de komende oud-papierconcepten vullen, op basis van wie het minst aan de beurt is geweest. */
export async function vulPlekkenAan(): Promise<void> {
  await eisBeheer();
  const { data, error } = await (await maakSupabase()).rpc('oud_papier_aanvullen', { p_proef: false });
  if (error) {
    console.error(`oud papier niet aangevuld: ${error.code ?? error.message}`);
    if (error.code === 'BK001' && error.message === 'geen_admin') redirect('/beheer');
    redirect(`${AANVULLEN}?mislukt=1`);
  }
  const uitkomst = leesAanvullen(data);
  redirect(
    `/beheer?aangevuld=${Math.min(uitkomst?.aantal ?? 0, 500)}&gegevens=${Math.min(uitkomst?.gegevens ?? 0, 500)}`,
  );
}

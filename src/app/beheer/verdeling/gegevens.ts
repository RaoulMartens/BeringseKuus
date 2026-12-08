// Wat het verdelingsoverzicht en de keuzelijsten van het formulier lezen (UC-012): de actieve leden en hun plekken bij de activiteiten van
// een seizoen. Alles via de rechten van de database: alleen een beheerder met een code leest alle plekken en leden. Aan de serverkant.

import {
  WERKDIENSTEN,
  type Dienst,
  type ExterneAfmelding,
  type ExterneBijeenkomst,
  type VerdelingLid,
} from '@/lib/verdeling';
import type { maakSupabase } from '@/lib/supabase/server';

type Supabase = Awaited<ReturnType<typeof maakSupabase>>;

/** Het seizoen van vandaag (public.huidig_seizoen), als beginjaar. */
export async function leesHuidigSeizoen(supabase: Supabase): Promise<number> {
  const { data, error } = await supabase.rpc('huidig_seizoen');
  if (error) throw new Error(`seizoen niet te lezen: ${error.code ?? error.message}`);
  return data;
}

/**
 * De leden die meetellen: actief, type lid, geen beheeraccount (dat telt nergens als lid mee). Een externe helper staat er niet
 * in (BG 9): dit overzicht is voor de leden.
 */
export async function leesVerdelingsleden(supabase: Supabase): Promise<VerdelingLid[]> {
  const { data, error } = await supabase
    .from('leden')
    .select('id, voornaam, achternaam')
    .eq('actief', true)
    .eq('type', 'lid')
    .eq('alleen_beheer', false)
    .order('voornaam')
    .order('achternaam');
  if (error) throw new Error(`leden niet te lezen: ${error.code ?? error.message}`);
  return data;
}

/**
 * De bezette werkplekken (WERKDIENSTEN) bij concepten en gepubliceerde activiteiten van het seizoen, dus niet de eindverantwoordelijke, BOB, bak en eten verzorgen. Een
 * geannuleerde activiteit telt niet mee (BG 5.4).
 */
export async function leesDiensten(supabase: Supabase, seizoen: number): Promise<Dienst[]> {
  const { data, error } = await supabase
    .from('rol_slots')
    .select('bezetter_id, rol_type, activiteiten!inner(seizoen, status)')
    .not('bezetter_id', 'is', null)
    .in('rol_type', [...WERKDIENSTEN])
    .eq('activiteiten.seizoen', seizoen)
    .in('activiteiten.status', ['concept', 'gepubliceerd'])
    .limit(5000);
  if (error) throw new Error(`diensten niet te lezen: ${error.code ?? error.message}`);
  return data.flatMap((slot): Dienst[] =>
    slot.bezetter_id ? [{ lidId: slot.bezetter_id, rol: slot.rol_type }] : [],
  );
}

/**
 * De externe bijeenkomsten van het seizoen (gepubliceerd, vlag `extern`) met de afmeldingen van de bestuursleden. De leden van het
 * bestuur komen uit de groep "Bestuur", beperkt tot de leden die meetellen (`leden`).
 */
export async function leesExtern(
  supabase: Supabase,
  seizoen: number,
  leden: readonly VerdelingLid[],
): Promise<{
  bestuur: VerdelingLid[];
  bijeenkomsten: ExterneBijeenkomst[];
  afmeldingen: ExterneAfmelding[];
}> {
  const { data: bijeenkomsten, error } = await supabase
    .from('activiteiten')
    .select('id, datum')
    .eq('extern', true)
    .eq('seizoen', seizoen)
    .eq('status', 'gepubliceerd')
    .limit(200);
  if (error) throw new Error(`externe bijeenkomsten niet te lezen: ${error.code ?? error.message}`);
  if (bijeenkomsten.length === 0) return { bestuur: [], bijeenkomsten: [], afmeldingen: [] };

  const [groep, afmeldingen] = await Promise.all([
    supabase.from('lid_groep').select('lid_id, groepen!inner(naam)').eq('groepen.naam', 'Bestuur').limit(500),
    supabase
      .from('afmeldingen')
      .select('lid_id, activiteit_id')
      .in(
        'activiteit_id',
        bijeenkomsten.map((bijeenkomst) => bijeenkomst.id),
      )
      .limit(5000),
  ]);
  if (groep.error) throw new Error(`bestuur niet te lezen: ${groep.error.code ?? groep.error.message}`);
  if (afmeldingen.error)
    throw new Error(`afmeldingen niet te lezen: ${afmeldingen.error.code ?? afmeldingen.error.message}`);
  const inBestuur = new Set(groep.data.map((rij) => rij.lid_id));
  return {
    bestuur: leden.filter((lid) => inBestuur.has(lid.id)),
    bijeenkomsten,
    afmeldingen: afmeldingen.data.map((rij) => ({ lidId: rij.lid_id, activiteitId: rij.activiteit_id })),
  };
}

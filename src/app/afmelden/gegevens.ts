// Wat de afmeldpagina's lezen. Alles via de rechten van de database: een lid ziet alleen gepubliceerde activiteiten voor zijn
// groepen (R15, R22), alleen bezette plekken (R13) en alleen zijn eigen afmelding. Aan de serverkant, nooit in de browser.

import { geldendeDeadline, type GeldendeDeadline } from '@/lib/afmelden';
import { isActiviteitStatus, type ActiviteitStatus } from '@/lib/programma';
import type { maakSupabase } from '@/lib/supabase/server';

type Supabase = Awaited<ReturnType<typeof maakSupabase>>;

export interface AfmeldActiviteit {
  id: string;
  naam: string;
  datum: string;
  verzameltijd: string | null;
  starttijd: string | null;
  locatie: string | null;
  afmeldDeadline: string | null;
  eindigtOm: string;
  status: ActiviteitStatus;
}

/** De activiteit zoals het afmeldscherm hem nodig heeft; leeg als hij er niet is of het lid hem niet mag zien. */
export async function leesAfmeldActiviteit(supabase: Supabase, id: string): Promise<AfmeldActiviteit | null> {
  const { data, error } = await supabase
    .from('mijn_activiteiten')
    .select('id, naam, datum, verzameltijd, starttijd, locatie, afmeld_deadline, eindigt_om, status')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`activiteit niet te lezen: ${error.code ?? error.message}`);
  if (!data?.id || !data.naam || !data.datum || !data.eindigt_om || !isActiviteitStatus(data.status))
    return null;
  return {
    id: data.id,
    naam: data.naam,
    datum: data.datum,
    verzameltijd: data.verzameltijd,
    starttijd: data.starttijd,
    locatie: data.locatie,
    afmeldDeadline: data.afmeld_deadline,
    eindigtOm: data.eindigt_om,
    status: data.status,
  };
}

/** De afmeld-deadline die voor dit lid geldt, of niets. De database beslist bij het afmelden zelf (meld_af); dit is voor de uitleg. */
export async function leesGeldendeDeadline(
  supabase: Supabase,
  activiteitId: string,
  lidId: string,
): Promise<GeldendeDeadline | null> {
  const [activiteit, doelgroep, eigen] = await Promise.all([
    supabase
      .from('activiteiten')
      .select('afmeld_deadline, min_aanwezigen, afmeld_deadline_aanhang')
      .eq('id', activiteitId)
      .single(),
    supabase
      .from('activiteit_groep')
      .select('groepen!inner(bezettingsregels)')
      .eq('activiteit_id', activiteitId),
    // Een beheerder leest alle koppelingen: daarom met het eigen lid-id.
    supabase.from('lid_groep').select('groepen!inner(bezettingsregels, aanhang)').eq('lid_id', lidId),
  ]);
  const fout = activiteit.error ?? doelgroep.error ?? eigen.error;
  if (fout) throw new Error(`afmeld-deadline niet te lezen: ${fout.code ?? fout.message}`);
  if (!activiteit.data || !doelgroep.data || !eigen.data) return null;
  return geldendeDeadline(
    {
      inRaad: eigen.data.some((rij) => rij.groepen.bezettingsregels),
      inAanhang: eigen.data.some((rij) => rij.groepen.aanhang),
    },
    {
      afmeldDeadline: activiteit.data.afmeld_deadline,
      minAanwezigen: activiteit.data.min_aanwezigen,
      // Geen groepen betekent iedereen, dus ook de Raad.
      raadInDoelgroep:
        doelgroep.data.length === 0 || doelgroep.data.some((rij) => rij.groepen.bezettingsregels),
      afmeldDeadlineAanhang: activiteit.data.afmeld_deadline_aanhang,
    },
  );
}

/** De rollen waarin dit lid bij de activiteit staat ("werker", "bob"); leeg als hij geen dienst heeft. */
export async function leesEigenRollen(
  supabase: Supabase,
  activiteitId: string,
  lidId: string,
): Promise<string[]> {
  const { data, error } = await supabase
    .from('rol_slots')
    .select('rol_type')
    .eq('activiteit_id', activiteitId)
    .eq('bezetter_id', lidId);
  if (error) throw new Error(`eigen plekken niet te lezen: ${error.code ?? error.message}`);
  return data.map((rij) => rij.rol_type);
}

/** De eigen afmelding bij de activiteit, of niets als het lid op aanwezig staat. Een beheerder leest alle afmeldingen: daarom met het lid-id. */
export async function leesEigenAfmelding(
  supabase: Supabase,
  activiteitId: string,
  lidId: string,
): Promise<{ toelichting: string | null; aangemaakt: string } | null> {
  const { data, error } = await supabase
    .from('afmeldingen')
    .select('toelichting, aangemaakt')
    .eq('activiteit_id', activiteitId)
    .eq('lid_id', lidId)
    .maybeSingle();
  if (error) throw new Error(`afmelding niet te lezen: ${error.code ?? error.message}`);
  return data;
}

'use server';

// Aanvinken (bestuur): een tik per persoon per moment komt hier uit (aanwezig_zetten). Geen formulier met een knop: de lijst past zich meteen aan en zet het daarna door; de
// database beslist wie het mag. Geeft ok of de reden terug.

import { redirect } from 'next/navigation';
import { z } from 'zod';

import { vertaalAanwezigheidsfout } from '@/lib/aanwezigheid';
import { eisBeheer } from '@/lib/beheer';
import { maakSupabase } from '@/lib/supabase/server';

const INVOER = z.object({
  activiteitId: z.uuid(),
  lidId: z.uuid(),
  moment: z.enum(['heen', 'terug', 'aanwezig']),
  aanwezig: z.boolean(),
});

export type AanvinkUitkomst = { ok: true } | { ok: false; melding: string };

export async function zetAanwezig(invoer: unknown): Promise<AanvinkUitkomst> {
  await eisBeheer();
  const gelezen = INVOER.safeParse(invoer);
  if (!gelezen.success) return { ok: false, melding: vertaalAanwezigheidsfout('') };

  const { error } = await (
    await maakSupabase()
  ).rpc('aanwezig_zetten', {
    p_activiteit_id: gelezen.data.activiteitId,
    p_lid_id: gelezen.data.lidId,
    p_moment: gelezen.data.moment,
    p_aanwezig: gelezen.data.aanwezig,
  });
  if (error) {
    console.error(`niet aangevinkt: ${error.code ?? error.message}`);
    if (error.code === 'BK001' && error.message === 'geen_admin') redirect('/beheer');
    return { ok: false, melding: vertaalAanwezigheidsfout(error.code === 'BK001' ? error.message : '') };
  }
  return { ok: true };
}

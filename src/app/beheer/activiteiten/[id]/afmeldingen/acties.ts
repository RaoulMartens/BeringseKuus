'use server';

// Afmeldingen bijwerken (bestuur): een tik per lid komt hier uit (afmelding_zetten). Geen formulier met een knop, zoals bij de aanwezigheid: de lijst past zich meteen aan
// en zet het daarna door; de database beslist wie het mag. Geeft ok of de reden terug.

import { redirect } from 'next/navigation';
import { z } from 'zod';

import { vertaalAfmeldingsfout } from '@/lib/afmeldingenbeheer';
import { eisBeheer } from '@/lib/beheer';
import { maakSupabase } from '@/lib/supabase/server';

const INVOER = z.object({
  activiteitId: z.uuid(),
  lidId: z.uuid(),
  afgemeld: z.boolean(),
});

export type AfmeldUitkomst = { ok: true } | { ok: false; melding: string };

export async function zetAfmelding(invoer: unknown): Promise<AfmeldUitkomst> {
  await eisBeheer();
  const gelezen = INVOER.safeParse(invoer);
  if (!gelezen.success) return { ok: false, melding: vertaalAfmeldingsfout('') };

  const { error } = await (
    await maakSupabase()
  ).rpc('afmelding_zetten', {
    p_activiteit_id: gelezen.data.activiteitId,
    p_lid_id: gelezen.data.lidId,
    p_afgemeld: gelezen.data.afgemeld,
  });
  if (error) {
    console.error(`afmelding niet gezet: ${error.code ?? error.message}`);
    if (error.code === 'BK001' && error.message === 'geen_admin') redirect('/beheer');
    return { ok: false, melding: vertaalAfmeldingsfout(error.code === 'BK001' ? error.message : '') };
  }
  return { ok: true };
}

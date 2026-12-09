'use server';

import { redirect } from 'next/navigation';

import { huidigeAuthGebruiker } from '@/lib/sessie';
import { maakSupabase } from '@/lib/supabase/server';

/** Een nieuwe link (UC-008 AF-1): de oude werkt niet meer, de agenda moet opnieuw worden gekoppeld. */
export async function vernieuwLink(): Promise<void> {
  if (!(await huidigeAuthGebruiker())) redirect('/inloggen');
  const supabase = await maakSupabase();
  const { error } = await supabase.rpc('agenda_token_vernieuwen');
  if (error) throw new Error(`nieuwe agendalink mislukt: ${error.code ?? error.message}`);
  redirect('/agenda?nieuw=1');
}

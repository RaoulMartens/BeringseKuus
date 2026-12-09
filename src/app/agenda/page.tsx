import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { Kaart } from '@/components/kaart/kaart';
import { Melding } from '@/components/melding/melding';
import { Schermkader } from '@/components/schermkader/schermkader';
import { feedAdres, gekoppeldTekst } from '@/lib/agenda/koppeling';
import { huidigeGebruiker } from '@/lib/gebruiker';
import { huidigeAuthGebruiker } from '@/lib/sessie';
import { maakSupabase } from '@/lib/supabase/server';

import { vernieuwLink } from './acties';
import { Koppelknoppen } from './koppelknoppen';
import stijl from './agenda.module.css';

export const metadata: Metadata = { title: 'Zet in je agenda – Ledenplatform' };

/**
 * Activiteiten in je agenda zetten (UC-008, wireframes agenda, agenda-gelukt, agenda-android en agenda-gekoppeld): een abonnement op je
 * persoonlijke feed, geen eenmalige download, zodat wijzigingen vanzelf meekomen. Het scherm zegt pas "gekoppeld" als de agenda-app de
 * feed echt heeft opgehaald (interactiecheck B1).
 */
export default async function Agenda({ searchParams }: { searchParams: Promise<{ nieuw?: string }> }) {
  if (!(await huidigeAuthGebruiker())) redirect('/inloggen');
  const gebruiker = await huidigeGebruiker();
  if (!gebruiker) redirect('/mijn');
  const { nieuw } = await searchParams;

  const supabase = await maakSupabase();
  const { data, error } = await supabase.rpc('agenda_koppeling');
  if (error) throw new Error(`agenda niet te lezen: ${error.code ?? error.message}`);
  const koppeling = data as { token: string; laatst_opgehaald: string | null };

  const kop = await headers();
  const host = kop.get('x-forwarded-host') ?? kop.get('host') ?? '';
  const adres = feedAdres(host, koppeling.token);

  return (
    <Schermkader
      titel="Zet de activiteiten in je agenda"
      terug={{ href: '/programma/mijn', tekst: 'Mijn diensten' }}
    >
      {nieuw === '1' && (
        <Melding soort="succes">
          Je hebt een nieuwe link. De oude werkt niet meer: koppel je agenda hieronder opnieuw.
        </Melding>
      )}
      {koppeling.laatst_opgehaald && (
        <Melding soort="succes">
          Je agenda is gekoppeld. {gekoppeldTekst(new Date(koppeling.laatst_opgehaald), new Date())}
        </Melding>
      )}
      <Kaart titel="Wat wil je in je agenda?">
        <Koppelknoppen adres={adres} />
      </Kaart>
      <p className={stijl.voet}>
        Wijzigingen komen vanzelf mee, soms pas na een paar uur. Meld je je af, dan verdwijnt de activiteit
        uit je agenda.
      </p>
      <form action={vernieuwLink} className={stijl.voet}>
        Link uitgelekt?{' '}
        <button type="submit" className={stijl.tekstknop}>
          Nieuwe link maken
        </button>
      </form>
    </Schermkader>
  );
}

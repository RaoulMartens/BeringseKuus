import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { Kaart } from '@/components/kaart/kaart';
import { Knop } from '@/components/knop/knop';
import { Melding } from '@/components/melding/melding';
import { Schermkader } from '@/components/schermkader/schermkader';
import { feedAdres, gekoppeldTekst, toestelUit, type Wat } from '@/lib/agenda/koppeling';
import { huidigeGebruiker } from '@/lib/gebruiker';
import { huidigeAuthGebruiker } from '@/lib/sessie';
import { maakSupabase } from '@/lib/supabase/server';

import { vernieuwLink } from './acties';
import { Koppelknoppen } from './koppelknoppen';
import stijl from './agenda.module.css';

export const metadata: Metadata = { title: 'Zet in je agenda – Ledenplatform' };

interface Koppeling {
  token: string;
  laatst_opgehaald: string | null;
  alleen_diensten: boolean | null;
  aantal_alles: number;
  aantal_diensten: number;
}

const TERUG_AGENDA = { href: '/agenda', tekst: 'Terug naar agenda' };
const TERUG_DIENSTEN = { href: '/programma/mijn', tekst: 'Terug naar Mijn diensten' };

function NaarMijnDiensten() {
  return (
    <div className={stijl.slot}>
      <Knop href="/programma/mijn">Terug naar Mijn diensten</Knop>
    </div>
  );
}

/**
 * Activiteiten in je agenda zetten (UC-008, ontwerp docs/visueel agenda, agenda-gelukt, agenda-android en agenda-gekoppeld): een
 * abonnement op je persoonlijke feed, geen eenmalige download, zodat wijzigingen vanzelf meekomen. Het scherm zegt pas "gekoppeld" als de
 * agenda-app de feed echt heeft opgehaald (interactiecheck B1). De tussenstappen staan op hetzelfde adres met ?stap=.
 */
export default async function Agenda({
  searchParams,
}: {
  searchParams: Promise<{ nieuw?: string; stap?: string }>;
}) {
  if (!(await huidigeAuthGebruiker())) redirect('/inloggen');
  const gebruiker = await huidigeGebruiker();
  if (!gebruiker) redirect('/mijn');
  const { nieuw, stap } = await searchParams;

  if (stap === 'bevestigen') {
    return (
      <Schermkader actief="mijndiensten" titel="Bevestig op je telefoon" terug={TERUG_AGENDA}>
        <div className={stijl.smal}>
          <Melding soort="info">
            Bevestig het op je telefoon. Daarna staan de activiteiten in je agenda.
          </Melding>
          <Kaart titel="Als er iets verandert">
            <p className={stijl.tekst}>
              Wijzigingen komen vanzelf mee, soms pas na een paar uur. Meld je je af, dan verdwijnt de
              activiteit uit je agenda.
            </p>
          </Kaart>
          <NaarMijnDiensten />
        </div>
      </Schermkader>
    );
  }

  if (stap === 'gekopieerd') {
    return (
      <Schermkader actief="mijndiensten" titel="Link gekopieerd" terug={TERUG_AGENDA}>
        <div className={stijl.smal}>
          <Melding soort="succes">
            Plak hem nu in Google Agenda op een computer, via &ldquo;Andere agenda&rsquo;s&rdquo; en
            &ldquo;Via URL&rdquo;.
          </Melding>
          <Kaart titel="Daarna">
            <p className={stijl.tekst}>
              Zodra Google Agenda hem ophaalt, zie je hier dat je agenda is gekoppeld.
            </p>
          </Kaart>
          <NaarMijnDiensten />
        </div>
      </Schermkader>
    );
  }

  const supabase = await maakSupabase();
  const { data, error } = await supabase.rpc('agenda_koppeling');
  if (error) throw new Error(`agenda niet te lezen: ${error.code ?? error.message}`);
  const koppeling = data as unknown as Koppeling;

  const kop = await headers();
  const host = kop.get('x-forwarded-host') ?? kop.get('host') ?? '';
  const adres = feedAdres(host, koppeling.token);
  const toestel = toestelUit(kop.get('user-agent') ?? '');
  const aantal: Record<Wat, number> = { alles: koppeling.aantal_alles, diensten: koppeling.aantal_diensten };
  const gekoppeld = koppeling.laatst_opgehaald !== null;
  const huidig: Wat | null = gekoppeld ? (koppeling.alleen_diensten ? 'diensten' : 'alles') : null;

  return (
    <Schermkader
      actief="mijndiensten"
      titel={gekoppeld ? 'Je agenda is gekoppeld' : 'Zet de activiteiten in je agenda'}
      terug={TERUG_DIENSTEN}
    >
      <div className={stijl.smal}>
        {nieuw === '1' && (
          <Melding soort="succes">
            Je hebt een nieuwe link. De oude werkt niet meer: koppel je agenda hieronder opnieuw.
          </Melding>
        )}
        {koppeling.laatst_opgehaald && (
          <Melding soort="succes">{gekoppeldTekst(new Date(koppeling.laatst_opgehaald), new Date())}</Melding>
        )}
        <Koppelknoppen adres={adres} aantal={aantal} toestel={toestel} huidig={huidig} />
        {gekoppeld && (
          <>
            <NaarMijnDiensten />
            <form action={vernieuwLink} className={stijl.klein}>
              Link uitgelekt?{' '}
              <button type="submit" className={stijl.tekstknop}>
                Nieuwe link maken
              </button>
            </form>
          </>
        )}
      </div>
    </Schermkader>
  );
}

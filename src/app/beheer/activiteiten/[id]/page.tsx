import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';

import { Aanwezigheidkaart } from '@/components/aanwezigheidkaart/aanwezigheidkaart';
import { Afmeldingenkaart } from '@/components/afmeldingenkaart/afmeldingenkaart';
import { Kaart } from '@/components/kaart/kaart';
import { Knop } from '@/components/knop/knop';
import { Lijst, Lijstrij } from '@/components/lijst/lijst';
import { Melding } from '@/components/melding/melding';
import { NietOpgeslagen, OngedaanKnop, Wijzigingsstand } from '@/components/nietopgeslagen/nietopgeslagen';
import { Schermkader } from '@/components/schermkader/schermkader';
import { Statuspaneel } from '@/components/statuspaneel/statuspaneel';
import { eisBeheer } from '@/lib/beheer';
import { huidigeGebruiker } from '@/lib/gebruiker';
import { langeDag } from '@/lib/programma';
import { zelfNietZichtbaarTekst } from '@/lib/publiceren';
import { maakSupabase } from '@/lib/supabase/server';
import { activiteitTitel, leesTabtitel } from '@/lib/tabtitel';

import { Activiteitformulier, FORMULIER_ID } from '../activiteitformulier';
import {
  leesActiviteit,
  leesAfgemeld,
  leesEigenGroepen,
  leesGroepen,
  leesKandidaten,
  leesRaadsleden,
  leesRollen,
} from '../gegevens';

import stijl from './activiteit.module.css';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  return leesTabtitel('Activiteit bewerken', async () => {
    const id = z.uuid().safeParse((await params).id);
    const activiteit = id.success ? await leesActiviteit(await maakSupabase(), id.data) : null;
    return activiteit && `${activiteitTitel(activiteit)} bewerken`;
  });
}

export default async function Activiteit({ params }: { params: Promise<{ id: string }> }) {
  await eisBeheer();
  // Een id dat geen uuid is, bestaat niet: dat hoeft de database niet te weten.
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();

  const supabase = await maakSupabase();
  const activiteit = await leesActiviteit(supabase, id.data);
  if (!activiteit) notFound();

  // De titel is de naam, de dag staat klein erboven (zoals in het ontwerp); lange namen breken zo niet af achter een streepje.
  const titel = activiteit.naam;
  const dag = langeDag(activiteit.datum);
  const datum = dag.charAt(0).toUpperCase() + dag.slice(1);
  const terug = { href: '/beheer', tekst: 'Terug naar activiteiten' };

  // Een geannuleerde activiteit is niet te wijzigen (annuleren is buiten de MVP); het scherm toont wat er staat.
  if (activiteit.status === 'geannuleerd') {
    const tijden = [activiteit.tekst.starttijd, activiteit.tekst.eindtijd].filter(Boolean).join(' – ');
    return (
      <Schermkader
        actief="beheer"
        titel={titel}
        datum={datum}
        terug={terug}
        zijkolom={
          <Statuspaneel status="Geannuleerd" uitleg="Leden zien dat deze activiteit niet doorgaat." />
        }
      >
        <Melding soort="info">Een geannuleerde activiteit is niet meer te wijzigen.</Melding>
        <Kaart titel="Wanneer en waar" lijst>
          <Lijst>
            <Lijstrij>{langeDag(activiteit.datum)}</Lijstrij>
            {tijden && <Lijstrij>{tijden}</Lijstrij>}
            {activiteit.tekst.locatie && <Lijstrij>{activiteit.tekst.locatie}</Lijstrij>}
          </Lijst>
        </Kaart>
      </Schermkader>
    );
  }
  const gepubliceerd = activiteit.status === 'gepubliceerd';
  const afgelopen = activiteit.afgelopen;

  const gebruiker = await huidigeGebruiker();
  const [{ groepen, aantalLeden, zonderAanhang }, kandidaten, rollen, afgemeld, eigenGroepen, raadsleden] =
    await Promise.all([
      leesGroepen(supabase),
      leesKandidaten(supabase, activiteit.id),
      leesRollen(supabase),
      leesAfgemeld(supabase, activiteit.id),
      gebruiker ? leesEigenGroepen(supabase, gebruiker.lidId) : Promise.resolve([]),
      leesRaadsleden(supabase),
    ]);
  // Bij een gepubliceerde activiteit voor een groep waar de beheerder zelf niet in zit, bestaat "Zo zien leden het" voor hem
  // niet (het ledenscherm is er dicht): de pagina zegt waarom, in plaats van een link naar niet gevonden.
  const zelfNiet = gepubliceerd
    ? zelfNietZichtbaarTekst(activiteit.gekozenGroepen, groepen, eigenGroepen)
    : null;
  return (
    <NietOpgeslagen
      onderwerp={activiteit.naam}
      datum={datum}
      uitleg={
        gepubliceerd
          ? 'Niemand heeft er bericht over gekregen. De activiteit blijft zoals hij was.'
          : 'Het concept blijft zoals je het voor het laatst opsloeg.'
      }
      terugTekst="Terug naar de activiteit"
      terugHref={terug.href}
    >
      <Schermkader
        actief="beheer"
        titel={titel}
        datum={datum}
        terug={terug}
        zijkolom={
          afgelopen ? (
            <Statuspaneel
              status="Geweest"
              stip="vol"
              stand={
                <Wijzigingsstand>
                  Deze activiteit is geweest. De indeling, de aanwezigheid en de afmeldingen kun je nog
                  aanpassen, de rest staat vast.
                </Wijzigingsstand>
              }
              onderaan={
                <Knop href={`/programma/${activiteit.id}`} soort="tekst">
                  Zo zien leden het
                </Knop>
              }
            >
              <Knop
                type="submit"
                soort="positief"
                icoon="opslaan"
                formulier={FORMULIER_ID}
                naam="actie"
                waarde="opslaan"
              >
                Indeling opslaan
              </Knop>
              <OngedaanKnop />
            </Statuspaneel>
          ) : gepubliceerd ? (
            <Statuspaneel
              status="Gepubliceerd"
              stip="vol"
              stand={
                <Wijzigingsstand>
                  Leden zien deze activiteit. Een wijziging zien ze meteen en ze krijgen er een mail van (niet
                  bij de notitie).
                </Wijzigingsstand>
              }
              onderaan={
                <>
                  {!zelfNiet && (
                    <Knop href={`/programma/${activiteit.id}`} soort="tekst">
                      Zo zien leden het
                    </Knop>
                  )}
                  <Knop href={`/beheer/activiteiten/${activiteit.id}/verwijderen`} soort="tekst-gevaar">
                    Activiteit verwijderen
                  </Knop>
                </>
              }
            >
              <Knop
                type="submit"
                soort="positief"
                icoon="opslaan"
                formulier={FORMULIER_ID}
                naam="actie"
                waarde="opslaan"
              >
                Wijzigingen opslaan
              </Knop>
              <OngedaanKnop />
            </Statuspaneel>
          ) : (
            <Statuspaneel
              status="Concept"
              stip="leeg"
              stand={<Wijzigingsstand>Alleen het bestuur ziet deze activiteit.</Wijzigingsstand>}
              nodig={activiteit.nogNodig}
              onderaan={
                <>
                  <OngedaanKnop soort="tekst" />
                  <Knop href={`/beheer/activiteiten/${activiteit.id}/verwijderen`} soort="tekst-gevaar">
                    Concept verwijderen
                  </Knop>
                </>
              }
            >
              <Knop
                type="submit"
                soort="positief"
                icoon="verzenden"
                formulier={FORMULIER_ID}
                naam="actie"
                waarde="publiceren"
              >
                Publiceren
              </Knop>
              <Knop
                type="submit"
                soort="secundair"
                icoon="opslaan"
                formulier={FORMULIER_ID}
                naam="actie"
                waarde="opslaan"
              >
                Opslaan als concept
              </Knop>
            </Statuspaneel>
          )
        }
      >
        {zelfNiet && !afgelopen && <Melding soort="info">{zelfNiet}</Melding>}
        <Activiteitformulier
          activiteitId={activiteit.id}
          versie={activiteit.versie}
          begin={{ tekst: activiteit.tekst, groepen: activiteit.gekozenGroepen }}
          groepen={groepen}
          aantalLeden={aantalLeden}
          zonderAanhang={zonderAanhang}
          plekken={activiteit.plekken}
          eindverantwoordelijke={activiteit.eindverantwoordelijke}
          kandidaten={kandidaten}
          rollen={rollen}
          afgemeld={afgemeld}
          bak={activiteit.bak}
          raadsleden={raadsleden}
          gepubliceerd={gepubliceerd}
          oudPapier={activiteit.oudPapier}
          afgelopen={afgelopen}
        />
        {gepubliceerd && <Aanwezigheidkaart activiteitId={activiteit.id} />}
        {gepubliceerd && <Afmeldingenkaart activiteitId={activiteit.id} />}
        <div className={stijl.verwijderMobiel}>
          <Knop href={`/beheer/activiteiten/${activiteit.id}/verwijderen`} soort="tekst-gevaar">
            {gepubliceerd ? 'Activiteit verwijderen' : 'Concept verwijderen'}
          </Knop>
        </div>
      </Schermkader>
    </NietOpgeslagen>
  );
}

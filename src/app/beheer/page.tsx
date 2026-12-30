import type { Metadata } from 'next';
import Link from 'next/link';
import { z } from 'zod';

import { Datumblok } from '@/components/datumblok/datumblok';
import { Kaart } from '@/components/kaart/kaart';
import { Knop } from '@/components/knop/knop';
import { Lijst, Lijstrij } from '@/components/lijst/lijst';
import { Melding } from '@/components/melding/melding';
import { Schermkader } from '@/components/schermkader/schermkader';
import { Statuslabel } from '@/components/statuslabel/statuslabel';
import { Tellers } from '@/components/tellers/tellers';
import { ExterneBijeenkomstenKaart } from '@/components/verdelingsraster/verdelingsraster';
import { eisBeheer } from '@/lib/beheer';
import {
  groepeerRegels,
  leesFilter,
  maakOverzicht,
  maakRij,
  type Filter,
  type OverzichtRegel,
  type OverzichtRij,
} from '@/lib/beheeroverzicht';
import { aantalTeBevestigen, ingangTekst } from '@/lib/beheerders';
import { ledenIngangTekst, maakLedenoverzicht } from '@/lib/leden';
import { huidigeGebruiker } from '@/lib/gebruiker';
import { dagTekst, maandKort, vandaagInNederland } from '@/lib/programma';
import { externSamenvatting, maakExternOverzicht, maakVerdeling } from '@/lib/verdeling';
import { naamUitLog } from '@/lib/verwijderen';
import { maakSupabase } from '@/lib/supabase/server';

import { leesZelfNietZichtbaar } from './activiteiten/gegevens';
import { leesBeheerderslijst } from './beheerders/gegevens';
import { leesLedenlijst } from './leden/gegevens';
import { leesDiensten, leesExtern, leesHuidigSeizoen, leesVerdelingsleden } from './verdeling/gegevens';
import stijl from './beheer.module.css';
import { Beheerreeks } from './reeks';

export const metadata: Metadata = { title: 'Beheer – Ledenplatform' };

const FILTERKOP: Record<Exclude<Filter, 'alles'>, string> = {
  diensten: 'Diensten nog in te delen',
  concepten: 'Concepten',
};

const LEEG: Record<Exclude<Filter, 'alles'>, string> = {
  diensten: 'Er zijn geen diensten meer in te delen.',
  concepten: 'Er zijn geen concepten.',
};

/** Het datumblok van een regel: vandaag en morgen als woord (in de themakleur), anders weekdag, dag en maand. */
function Dagblok({ regel }: { regel: OverzichtRegel }) {
  const nabij = regel.dag === 'Vandaag' || regel.dag === 'Morgen';
  const dag = dagTekst(regel.datum);
  return (
    <Datumblok
      weekdag={nabij ? regel.dag : dag.weekdag}
      dag={dag.dag}
      maand={nabij ? undefined : maandKort(regel.datum)}
      lang={nabij ? `${regel.dag}, ${dag.lang}` : dag.lang}
      vandaag={nabij}
    />
  );
}

function Regels({ regels, zonderKop }: { regels: OverzichtRegel[]; zonderKop?: boolean }) {
  return (
    <Lijst zonderKop={zonderKop}>
      {groepeerRegels(regels).map((item) => {
        // Dezelfde activiteit met dezelfde taak op drie of meer dagen na elkaar is één rij die opengaat.
        if (item.soort === 'reeks') return <Beheerreeks key={item.regels[0]?.id} regels={item.regels} />;
        const regel = item.regel;
        return (
          <Lijstrij key={regel.id} href={`/beheer/activiteiten/${regel.id}`}>
            <span className={stijl.metBlok}>
              <Dagblok regel={regel} />
              <span className={stijl.rijInhoud}>
                <span className={stijl.tekst}>
                  <strong className={stijl.naam}>
                    {regel.naam}
                    {regel.tijd && (
                      <>
                        {', '}
                        <span className={stijl.tijd}>{regel.tijd}</span>
                      </>
                    )}
                  </strong>
                  {regel.taak && <span className={stijl.taak}>{regel.taak}</span>}
                  {!regel.taak && regel.aanwezigheid && (
                    <span className={stijl.aanwezig}>{regel.aanwezigheid}</span>
                  )}
                </span>
                {regel.status === 'concept' && (
                  <span className={stijl.label}>
                    <Statuslabel status="concept" compactOpTelefoon>
                      concept
                    </Statuslabel>
                  </span>
                )}
              </span>
            </span>
          </Lijstrij>
        );
      })}
    </Lijst>
  );
}

/** Het aanmaken: een zijkaart op een groot scherm, een knop direct onder de kop op een telefoon (ontwerpbesluit). */
function Aanmaken() {
  return (
    <div className={stijl.nietOpMobiel}>
      <Kaart titel="Nieuwe activiteit" ondertitel="Begint als concept. Leden zien hem pas als je publiceert.">
        <div className={stijl.knoppen}>
          <Knop href="/beheer/activiteiten/nieuw" soort="positief" icoon="plus" icoonGewicht="bold">
            Activiteit aanmaken
          </Knop>
          <div className={stijl.scheiding}>
            <Knop href="/beheer/activiteiten/bulk" soort="secundair" icoon="kopie">
              Meerdere tegelijk aanmaken
            </Knop>
          </div>
        </div>
      </Kaart>
    </div>
  );
}

/**
 * De ingangen naar Leden, Beheerders en het wijzigingenlog in één kaart (wireframe admin-activiteiten, "Ledenbeheer"): de naam vet, daaronder de taak
 * in woorden (wie nog niet is ingelogd, welke toegang nog bevestigd moet worden). Is er niets te doen, dan staat er dat.
 */
function Ledenbeheerkaart({
  nogNietIngelogd,
  teBevestigen,
}: {
  nogNietIngelogd: number;
  teBevestigen: number;
}) {
  const rijen = [
    {
      href: '/beheer/leden',
      naam: 'Leden',
      taak: nogNietIngelogd === 0 ? null : ledenIngangTekst(nogNietIngelogd),
    },
    {
      href: '/beheer/beheerders',
      naam: 'Beheerders',
      taak: teBevestigen === 0 ? null : ingangTekst(teBevestigen),
    },
    { href: '/beheer/wijzigingen', naam: 'Wijzigingen', taak: 'Wie deed wat' },
  ];
  return (
    <Kaart titel="Ledenbeheer" label lijst>
      <Lijst>
        {rijen.map((rij) => (
          <Lijstrij key={rij.href} href={rij.href}>
            <span className={stijl.tekst}>
              <strong className={stijl.ingang}>{rij.naam}</strong>
              <span className={stijl.aanwezig}>{rij.taak ?? 'Niets te doen'}</span>
            </span>
          </Lijstrij>
        ))}
      </Lijst>
    </Kaart>
  );
}

/**
 * De ingang naar "Diensten en afmeldingen" (UC-012, wireframe admin-activiteiten, "Indelen"): een eigen kaart naast Ledenbeheer, met in woorden hoeveel
 * leden nog geen dienst hebben.
 */
function Indelenkaart({ nogNiet }: { nogNiet: number }) {
  return (
    <Kaart titel="Indelen" label lijst>
      <Lijst>
        <Lijstrij href="/beheer/verdeling">
          <span className={stijl.tekst}>
            <strong className={stijl.ingang}>Diensten en afmeldingen</strong>
            <span className={stijl.aanwezig}>
              {nogNiet === 0
                ? 'Iedereen heeft een dienst'
                : `${nogNiet} ${nogNiet === 1 ? 'lid' : 'leden'} nog zonder dienst`}
            </span>
          </span>
        </Lijstrij>
      </Lijst>
    </Kaart>
  );
}

export default async function Beheer({
  searchParams,
}: {
  searchParams: Promise<{
    filter?: string | string[];
    opgeslagen?: string | string[];
    gepubliceerd?: string | string[];
    verwijderd?: string | string[];
    aangemaakt?: string | string[];
    reekswijzigd?: string | string[];
    reekspubliceerd?: string | string[];
    schemaingedeeld?: string | string[];
    aangevuld?: string | string[];
    gegevens?: string | string[];
    /** Voor de browsertests: het beginjaar van een ander seizoen voor "Wie is aan de beurt?"; staat niet in het scherm. */
    seizoen?: string | string[];
  }>;
}) {
  await eisBeheer();
  const parameters = await searchParams;
  const filter = leesFilter(parameters.filter);
  // Na het opslaan of publiceren: het id van de activiteit. Geen tekst in de adresbalk: wat er staat, komt uit de database.
  const opgeslagen = z.uuid().safeParse(parameters.opgeslagen);
  const gepubliceerd = z.uuid().safeParse(parameters.gepubliceerd);
  const verwijderd = z.uuid().safeParse(parameters.verwijderd);
  // Na "N concepten aanmaken": het aantal (meerdere activiteiten tegelijk, UC-006). Alleen een getal; verder niets in de adresbalk.
  const aangemaakt = z.coerce.number().int().min(1).max(200).safeParse(parameters.aangemaakt);
  // Na "Opslaan als concept" of "Alle N dagen publiceren" bij een reeks: alleen het aantal dagen.
  const reekswijzigd = z.coerce.number().int().min(1).max(50).safeParse(parameters.reekswijzigd);
  // Na het importeren van het oud papier-schema: het aantal indelingen.
  const schemaingedeeld = z.coerce.number().int().min(1).max(500).safeParse(parameters.schemaingedeeld);
  // Na het aanvullen van lege oud-papierplekken: het aantal plekken.
  const aangevuld = z.coerce.number().int().min(0).max(500).safeParse(parameters.aangevuld);
  const aangevuldGegevens = z.coerce.number().int().min(0).max(500).safeParse(parameters.gegevens);
  const reekspubliceerd = z.coerce.number().int().min(1).max(50).safeParse(parameters.reekspubliceerd);
  const supabase = await maakSupabase();
  const teBevestigen = aantalTeBevestigen(await leesBeheerderslijst(supabase));
  const nogNietIngelogd = maakLedenoverzicht(await leesLedenlijst(supabase)).aandacht.length;

  // "Wie is aan de beurt?" (UC-012): alle leden met hun aantal diensten dit seizoen, de minste eerst. Het systeem telt en laat zien;
  // het bestuur beslist. `?seizoen=` is er voor een ander seizoen (de browsertests), maar staat niet in het scherm.
  const gevraagdSeizoen = z.coerce.number().int().min(2000).max(2100).safeParse(parameters.seizoen);
  const seizoen = gevraagdSeizoen.success ? gevraagdSeizoen.data : await leesHuidigSeizoen(supabase);
  const [verdelingsleden, verdelingsdiensten] = await Promise.all([
    leesVerdelingsleden(supabase),
    leesDiensten(supabase, seizoen),
  ]);
  const verdeling = maakVerdeling(verdelingsleden, verdelingsdiensten);
  const extern = await leesExtern(supabase, seizoen, verdelingsleden);
  const externOverzicht = maakExternOverzicht(
    extern.bestuur,
    extern.bijeenkomsten,
    extern.afmeldingen,
    vandaagInNederland(new Date()),
  );

  // De rijen komen uit de database (public.beheeroverzicht(), alleen voor een beheerder met een code); de tijd van de
  // activiteit komt uit activiteiten. Wat een regel wil zeggen, maakt src/lib/beheeroverzicht.ts.
  const { data: rijen, error } = await supabase.rpc('beheeroverzicht');
  if (error) throw new Error(`beheeroverzicht niet te lezen: ${error.code ?? error.message}`);

  const tijdPerId = new Map<string, string | null>();
  const heeftDeadline = new Set<string>();
  if (rijen.length > 0) {
    const { data: tijden, error: tijdFout } = await supabase
      .from('activiteiten')
      .select('id, verzameltijd, starttijd, afmeld_deadline')
      .in(
        'id',
        rijen.map((rij) => rij.activiteit_id),
      );
    if (tijdFout) throw new Error(`activiteiten niet te lezen: ${tijdFout.code ?? tijdFout.message}`);
    for (const tijd of tijden) {
      tijdPerId.set(tijd.id, tijd.verzameltijd ?? tijd.starttijd);
      if (tijd.afmeld_deadline) heeftDeadline.add(tijd.id);
    }
  }

  // Voor welke groep een activiteit is: de namen, zodat er "alleen Bestuur" staat.
  const groepenPerId = new Map<string, string[]>();
  const metGroep = rijen.filter((rij) => rij.alleen_groepen).map((rij) => rij.activiteit_id);
  if (metGroep.length > 0) {
    const [doelgroepen, groepen] = await Promise.all([
      supabase.from('activiteit_groep').select('activiteit_id, groep_id').in('activiteit_id', metGroep),
      supabase.from('groepen').select('id, naam').order('volgorde'),
    ]);
    const fout = doelgroepen.error ?? groepen.error;
    if (fout) throw new Error(`doelgroepen niet te lezen: ${fout.code ?? fout.message}`);
    for (const id of metGroep) {
      const gekozen = doelgroepen.data?.filter((d) => d.activiteit_id === id).map((d) => d.groep_id) ?? [];
      groepenPerId.set(id, groepen.data?.filter((g) => gekozen.includes(g.id)).map((g) => g.naam) ?? []);
    }
  }

  const overzichtsrijen = rijen.flatMap((rij): OverzichtRij[] =>
    // Zonder afmeld-deadline geldt het minimum niet (BA-5): dan is er ook geen "te weinig" om te melden.
    maakRij(
      { ...rij, min_aanwezigen: heeftDeadline.has(rij.activiteit_id) ? rij.min_aanwezigen : null },
      tijdPerId.get(rij.activiteit_id) ?? null,
      groepenPerId.get(rij.activiteit_id),
    ),
  );
  const overzicht = maakOverzicht(overzichtsrijen, vandaagInNederland(new Date()), filter);
  const bewaard = opgeslagen.success
    ? overzichtsrijen.find((rij) => rij.activiteitId === opgeslagen.data)
    : undefined;
  const nuGepubliceerd = gepubliceerd.success
    ? overzichtsrijen.find((rij) => rij.activiteitId === gepubliceerd.data)
    : undefined;

  // Na het publiceren voor een groep waar de beheerder zelf niet in zit: Start toont hem niet, dus zegt het scherm dat erbij.
  let zelfNiet: string | null = null;
  if (nuGepubliceerd && nuGepubliceerd.status !== 'concept') {
    const gebruiker = await huidigeGebruiker();
    if (gebruiker)
      zelfNiet = await leesZelfNietZichtbaar(supabase, nuGepubliceerd.activiteitId, gebruiker.lidId);
  }

  // Een verwijderd concept bestaat niet meer: de naam staat nog in het wijzigingenlog (alleen voor een beheerder te lezen).
  let verwijderdeNaam: string | null | undefined;
  if (verwijderd.success) {
    const { data: regel, error: logFout } = await supabase
      .from('wijzigingen_log')
      .select('omschrijving')
      .in('actie', ['concept_verwijderd', 'activiteit_verwijderd'])
      .eq('rij_id', verwijderd.data)
      .order('moment', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (logFout) throw new Error(`wijzigingenlog niet te lezen: ${logFout.code ?? logFout.message}`);
    verwijderdeNaam = regel ? naamUitLog(regel.omschrijving) : undefined;
  }

  const tellers = [
    {
      href: filter === 'diensten' ? '/beheer' : '/beheer?filter=diensten',
      aantal: overzicht.tellers.diensten,
      label: 'diensten nog in te delen',
      actief: filter === 'diensten',
    },
    {
      href: filter === 'concepten' ? '/beheer' : '/beheer?filter=concepten',
      aantal: overzicht.tellers.concepten,
      label: overzicht.tellers.concepten === 1 ? 'concept' : 'concepten',
      actief: filter === 'concepten',
    },
  ];

  return (
    <Schermkader
      actief="beheer"
      titel="Activiteiten"
      zijkolom={
        <>
          <Aanmaken />
          <Ledenbeheerkaart nogNietIngelogd={nogNietIngelogd} teBevestigen={teBevestigen} />
          {verdelingsleden.length > 0 && <Indelenkaart nogNiet={verdeling.nogNiet} />}
          {externOverzicht.length > 0 && (
            <ExterneBijeenkomstenKaart
              rijen={externOverzicht}
              samenvatting={externSamenvatting(extern.bijeenkomsten, vandaagInNederland(new Date()))}
            />
          )}
        </>
      }
    >
      <div className={stijl.alleenMobiel}>
        <Knop href="/beheer/activiteiten/nieuw" soort="positief" icoon="plus" icoonGewicht="bold">
          Activiteit aanmaken
        </Knop>
        <Knop href="/beheer/activiteiten/bulk" soort="secundair">
          Meerdere aanmaken
        </Knop>
      </div>
      {reekswijzigd.success && (
        <Melding soort="succes">
          <strong>{reekswijzigd.data} dagen bijgewerkt.</strong> Leden zien ze pas als je publiceert.
        </Melding>
      )}
      {reekspubliceerd.success && (
        <Melding soort="succes">
          <strong>{reekspubliceerd.data} dagen gepubliceerd.</strong> Leden zien ze nu. Wie al een plek heeft,
          krijgt een mail.
        </Melding>
      )}
      {schemaingedeeld.success && (
        <Melding soort="succes">
          <strong>
            {schemaingedeeld.data === 1 ? '1 indeling' : `${schemaingedeeld.data} indelingen`} uit het oud
            papier-schema.
          </strong>{' '}
          Dagen zonder activiteit zijn aangemaakt als concept; leden zien niets tot je publiceert.
        </Melding>
      )}
      {aangevuld.success && aangevuldGegevens.success && aangevuld.data + aangevuldGegevens.data > 0 && (
        <Melding soort="succes">
          <strong>
            {aangevuld.data > 0 &&
              `${aangevuld.data === 1 ? '1 plek' : `${aangevuld.data} plekken`} aangevuld bij oud papier.`}
            {aangevuld.data > 0 && aangevuldGegevens.data > 0 && ' '}
            {aangevuldGegevens.data > 0 &&
              `${aangevuldGegevens.data === 1 ? '1 dag kreeg' : `${aangevuldGegevens.data} dagen kregen`} tijden en locatie.`}
          </strong>{' '}
          Het zijn nog concepten; leden zien niets tot je publiceert.
        </Melding>
      )}
      {aangemaakt.success && (
        <Melding soort="succes">
          <strong>
            {aangemaakt.data === 1 ? '1 concept aangemaakt.' : `${aangemaakt.data} concepten aangemaakt.`}
          </strong>{' '}
          Leden zien ze pas als je publiceert.
        </Melding>
      )}
      {bewaard?.status === 'concept' && (
        <Melding soort="succes">
          <strong>{bewaard.naam} is opgeslagen als concept.</strong> Leden zien hem pas als je publiceert.
        </Melding>
      )}
      {bewaard?.status === 'gepubliceerd' && (
        <Melding soort="succes">
          <strong>{bewaard.naam} is bijgewerkt.</strong> Leden zien de wijziging meteen en krijgen er een mail
          van (niet bij de notitie).
        </Melding>
      )}
      {nuGepubliceerd && nuGepubliceerd.status !== 'concept' && (
        <Melding soort="succes">
          <strong>{nuGepubliceerd.naam} is gepubliceerd.</strong> Leden zien hem nu.
        </Melding>
      )}
      {zelfNiet && <Melding soort="info">{zelfNiet}</Melding>}
      {verwijderdeNaam !== undefined && (
        <Melding soort="succes">
          <strong>
            {verwijderdeNaam ? `${verwijderdeNaam} is verwijderd.` : 'Het concept is verwijderd.'}
          </strong>
        </Melding>
      )}
      <Tellers tellers={tellers} naam="Filter op wat er te doen is" />

      {filter !== 'alles' ? (
        <>
          <div className={stijl.filterkop}>
            <h2>{FILTERKOP[filter]}</h2>
            <Link href="/beheer">Alles tonen</Link>
          </div>
          {overzicht.aandacht.length === 0 ? (
            <p className={stijl.leeg}>{LEEG[filter]}</p>
          ) : (
            <Kaart lijst>
              <Regels regels={overzicht.aandacht} zonderKop />
            </Kaart>
          )}
        </>
      ) : overzicht.aandacht.length === 0 && overzicht.opOrde.length === 0 ? (
        <p className={stijl.leeg}>Er zijn nog geen komende activiteiten.</p>
      ) : (
        <>
          {overzicht.aandacht.length > 0 && (
            <Kaart titel="Vraagt aandacht" label lijst>
              <Regels regels={overzicht.aandacht} />
            </Kaart>
          )}
          {overzicht.opOrde.length > 0 && (
            <Kaart titel="Op orde" label lijst>
              <Regels regels={overzicht.opOrde} />
            </Kaart>
          )}
        </>
      )}
    </Schermkader>
  );
}

'use client';

// Het formulier voor een activiteit (UC-004, wireframes admin-activiteit-nieuw en admin-activiteit-voor-wie-concept): wanneer
// en waar, voor wie, de rolbezetting en het afmelden. Opslaan (de knop staat in het statuspaneel, naast dit formulier) stuurt
// alles in één keer naar de server (acties.ts). Een fout komt bij het veld, en wat de beheerder had ingevuld blijft staan.
// De controle in de browser is uit (noValidate): de teksten van de server zijn de teksten uit het ontwerp, en voor een
// schermlezer zijn ze overal hetzelfde.

import { useActionState, useEffect, useMemo, useRef } from 'react';

import { Aankruislijst } from '@/components/aankruislijst/aankruislijst';
import { Kaart } from '@/components/kaart/kaart';
import { Melding } from '@/components/melding/melding';
import { useNietOpgeslagen } from '@/components/nietopgeslagen/nietopgeslagen';
import { Veld } from '@/components/veld/veld';
import { Tekstvak } from '@/components/veld/tekstvak';
import { TEKENS_NAAM, TEKENS_NOTITIE } from '@/lib/activiteitformulier';
import { bakUitTekst, type BakPlek } from '@/lib/bak';
import {
  leesInvoer,
  verschilActiviteit,
  zelfdeInvoer,
  type ActiviteitNamen,
  type Invoer,
} from '@/lib/nietopgeslagen';

import { slaActiviteitOp, type FormulierStaat } from './acties';
import { Bak } from './bak';
import type { Kandidaat } from './gegevens';
import { Plekken, type BestaandePlek, type Eindverantwoordelijke, type Rolkeuze } from './plekken';

import stijl from './activiteitformulier.module.css';

export const FORMULIER_ID = 'activiteit-formulier';

export interface Begin {
  tekst: Record<string, string>;
  groepen: string[];
}

export interface Groep {
  id: string;
  naam: string;
  leden: number;
}

interface Eigenschappen {
  /** Leeg bij een nieuwe activiteit. */
  activiteitId: string | null;
  versie: number | null;
  begin: Begin;
  groepen: Groep[];
  aantalLeden: number;
  /** De aanhang valt niet onder Iedereen: dan staat dat bij het aantal. */
  zonderAanhang?: boolean;
  plekken: BestaandePlek[];
  eindverantwoordelijke: Eindverantwoordelijke;
  /** Wie er in de keuzelijsten van de plekken kan staan. */
  kandidaten: Kandidaat[];
  /** De rollen die de beheerder voor een nieuwe plek kan kiezen. */
  rollen: Rolkeuze[];
  /** Wie zich voor deze activiteit heeft afgemeld. */
  afgemeld: string[];
  /** De bak (BA-8): staat hij aan, en wie zit erin. */
  bak: { actief: boolean; plekken: BakPlek[] };
  /** De leden van de Raad van Elf, om de bak mee te vullen als hij wordt aangezet. */
  raadsleden: string[];
  /** De activiteit is al gepubliceerd: leden zien elke wijziging direct (en krijgen er een mail van, behalve bij de notitie). */
  gepubliceerd?: boolean;
  /** Oud papier: de eindtijd en de eindverantwoordelijke zijn niet verplicht. */
  oudPapier?: boolean;
  /** Al geweest: alleen de indeling is nog te wijzigen; de rest van het formulier is er niet. */
  afgelopen?: boolean;
}

const START: FormulierStaat = { fouten: {}, melding: null, waarden: null, kenmerk: 'start', bak: null };

function ledenTekst(aantal: number, zonderAanhang = false): string {
  return `${aantal} ${aantal === 1 ? 'lid' : 'leden'}${zonderAanhang ? ', zonder de aanhang' : ''}`;
}

export function Activiteitformulier({
  activiteitId,
  versie,
  begin,
  groepen,
  aantalLeden,
  zonderAanhang = false,
  plekken,
  eindverantwoordelijke,
  kandidaten,
  rollen,
  afgemeld,
  bak,
  raadsleden,
  gepubliceerd = false,
  oudPapier = false,
  afgelopen = false,
}: Eigenschappen) {
  const [staat, actie] = useActionState<FormulierStaat, FormData>(slaActiviteitOp, START);
  const formulier = useRef<HTMLFormElement>(null);
  const { fouten } = staat;
  const heeftFouten = Object.keys(fouten).length > 0;

  // Na een fout naar het eerste veld met een fout, zodat toetsenbord en schermlezer er meteen zijn.
  useEffect(() => {
    if (staat.waarden) formulier.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [staat]);

  // Wat er is gewijzigd sinds het scherm opende, voor de teller, de stippen en de vraag bij het weggaan. Het formulier zelf is de bron: de
  // velden houden hun eigen waarde, en de plekken en de bak zetten verborgen velden neer (daarvoor de MutationObserver).
  const { meld, velden } = useNietOpgeslagen();
  const namen = useMemo<ActiviteitNamen>(
    () => ({
      plekken,
      eindverantwoordelijke,
      leden: Object.fromEntries(kandidaten.map((k) => [k.id, k.naam])),
      groepen: Object.fromEntries(groepen.map((g) => [g.id, g.naam])),
    }),
    [plekken, eindverantwoordelijke, kandidaten, groepen],
  );
  const invoerBijBegin = useRef<Invoer | null>(null);
  useEffect(() => {
    const el = formulier.current;
    if (!el) return;
    const meet = () => {
      const nu = leesInvoer(new FormData(el));
      invoerBijBegin.current ??= nu;
      const verschil = verschilActiviteit(invoerBijBegin.current, nu, namen);
      meld({
        ...verschil,
        naam: activiteitId === null ? nu.naam?.[0]?.trim() : undefined,
        anders: !zelfdeInvoer(invoerBijBegin.current, nu),
      });
    };
    // Na een klik of toets eerst React laten tekenen, dan meten.
    const straks = () => window.setTimeout(meet, 0);
    meet();
    const kijker = new MutationObserver(meet);
    kijker.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ['value'] });
    for (const soort of ['input', 'change', 'reset']) el.addEventListener(soort, straks);
    return () => {
      kijker.disconnect();
      for (const soort of ['input', 'change', 'reset']) el.removeEventListener(soort, straks);
    };
  }, [activiteitId, meld, namen, staat]);
  const isGewijzigd = (veld: string): boolean => velden.includes(veld);

  // Wat er was ingevuld komt terug na een fout; anders de waarde van de activiteit.
  const waarde = (veld: string): string => staat.waarden?.tekst[veld] ?? begin.tekst[veld] ?? '';

  return (
    <form id={FORMULIER_ID} action={actie} ref={formulier} noValidate className={stijl.formulier}>
      {/* Enter in een veld drukt op de eerste verzendknop in de pagina: dat moet Opslaan als concept zijn, niet Publiceren (die
          knoppen staan in het statuspaneel, buiten het formulier). Deze knop is er alleen daarvoor: geen tabstop, niet voorgelezen. */}
      <button
        type="submit"
        name="actie"
        value="opslaan"
        tabIndex={-1}
        aria-hidden="true"
        className={stijl.standaardknop}
      />
      <input type="hidden" name="modus" value={activiteitId ? 'bewerken' : 'nieuw'} />
      {activiteitId && <input type="hidden" name="activiteit_id" value={activiteitId} />}
      {versie !== null && <input type="hidden" name="versie" value={versie} />}
      {afgelopen && <input type="hidden" name="afgelopen" value="1" />}

      {staat.melding && (
        <Melding soort="fout" rol="alert">
          {staat.melding}
        </Melding>
      )}
      {!staat.melding && heeftFouten && (
        <Melding soort="fout" rol="alert">
          Het opslaan is niet gelukt. Kijk bij de gemarkeerde velden wat er moet worden aangepast.
        </Melding>
      )}

      {!afgelopen && (
        <>
          <Kaart
            titel="Wanneer en waar"
            ondertitel={
              gepubliceerd
                ? 'Leden zien een wijziging meteen en krijgen er een mail van (niet bij de notitie).'
                : 'Velden met * zijn verplicht om te kunnen publiceren. Opslaan als concept kan altijd, ook halfaf.'
            }
          >
            <div className={stijl.velden}>
              <Veld
                id="naam"
                name="naam"
                label="Naam *"
                maxLength={TEKENS_NAAM}
                defaultValue={waarde('naam')}
                gewijzigd={isGewijzigd('naam')}
                fout={fouten.naam}
              />
              {/* Wanneer: de datum en de drie tijden in één rij (op een telefoon de datum eerst, daaronder de tijden). Met "Geen vaste
                  tijd" aangevinkt verdwijnen de tijden (CSS :has, zonder state); de server negeert ze dan ook. */}
              <div className={stijl.wanneerblok}>
                <div className={stijl.wanneer}>
                  <Veld
                    id="datum"
                    name="datum"
                    label="Datum *"
                    type="date"
                    icoon="kalender"
                    defaultValue={waarde('datum')}
                    gewijzigd={isGewijzigd('datum')}
                    fout={fouten.datum}
                  />
                  <div className={stijl.tijdveld}>
                    <Veld
                      id="verzameltijd"
                      name="verzameltijd"
                      label="Verzameltijd"
                      type="time"
                      icoon="klok"
                      defaultValue={waarde('verzameltijd')}
                      gewijzigd={isGewijzigd('verzameltijd')}
                      fout={fouten.verzameltijd}
                    />
                    <Veld
                      id="starttijd"
                      name="starttijd"
                      label="Starttijd *"
                      type="time"
                      icoon="klok"
                      defaultValue={waarde('starttijd')}
                      gewijzigd={isGewijzigd('starttijd')}
                      fout={fouten.starttijd}
                    />
                    <Veld
                      id="eindtijd"
                      name="eindtijd"
                      label={oudPapier ? 'Eindtijd' : 'Eindtijd *'}
                      type="time"
                      icoon="klok"
                      defaultValue={waarde('eindtijd')}
                      gewijzigd={isGewijzigd('eindtijd')}
                      fout={fouten.eindtijd}
                    />
                  </div>
                </div>
                <label className={stijl.extern}>
                  <input
                    type="checkbox"
                    name="geen_vaste_tijd"
                    value="ja"
                    defaultChecked={waarde('geen_vaste_tijd') === 'ja'}
                    key={staat.kenmerk}
                    aria-describedby={fouten.geen_vaste_tijd ? 'geen_vaste_tijd-fout' : undefined}
                  />
                  <span>
                    Geen vaste tijd
                    <small>Ieder kiest zelf wanneer die dag, bijvoorbeeld donateurskaarten verkopen.</small>
                    {fouten.geen_vaste_tijd && (
                      <small id="geen_vaste_tijd-fout" className={stijl.fout}>
                        {fouten.geen_vaste_tijd}
                      </small>
                    )}
                  </span>
                </label>
              </div>
              {activiteitId === null && (
                <Veld
                  id="aantal_dagen"
                  name="aantal_dagen"
                  label="Aantal dagen"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={14}
                  hulp="1 is één dag. Meer: dezelfde activiteit op opeenvolgende dagen vanaf deze datum, als concepten. Je kunt ze daarna samen wijzigen en publiceren."
                  defaultValue={waarde('aantal_dagen') || '1'}
                  gewijzigd={isGewijzigd('aantal_dagen')}
                  fout={fouten.aantal_dagen}
                />
              )}
              <Veld
                id="locatie"
                name="locatie"
                label="Locatie *"
                icoon="locatie"
                maxLength={200}
                defaultValue={waarde('locatie')}
                gewijzigd={isGewijzigd('locatie')}
                fout={fouten.locatie}
              />
              <div className={stijl.rij}>
                <Veld
                  id="bus_vertrektijd"
                  name="bus_vertrektijd"
                  label="Busvertrek"
                  type="time"
                  icoon="bus"
                  hulp="Leeg: er rijdt geen bus."
                  defaultValue={waarde('bus_vertrektijd')}
                  gewijzigd={isGewijzigd('bus_vertrektijd')}
                  fout={fouten.bus_vertrektijd}
                />
                <Veld
                  id="bus_locatie"
                  name="bus_locatie"
                  label="Andere vertrekplaats"
                  maxLength={200}
                  hulp="Leeg: de bus vertrekt van de vaste plek van de vereniging."
                  defaultValue={waarde('bus_locatie')}
                  gewijzigd={isGewijzigd('bus_locatie')}
                  fout={fouten.bus_locatie}
                />
              </div>
              <Aankruislijst
                key={staat.kenmerk}
                naam="groep"
                legenda="Voor wie"
                uitleg="Kies een of meer groepen (bijvoorbeeld Bestuur en Raad van Elf) en alleen die leden zien de activiteit."
                alles={{ label: 'Iedereen', toelichting: ledenTekst(aantalLeden, zonderAanhang) }}
                opties={groepen.map((groep) => ({
                  waarde: groep.id,
                  label: groep.naam,
                  toelichting: ledenTekst(groep.leden),
                }))}
                gekozen={staat.waarden?.groepen ?? begin.groepen}
                uitklapbaar={{ icoon: 'groep' }}
                fout={fouten.groepen}
              />
              <label className={stijl.extern}>
                <input
                  type="checkbox"
                  name="extern"
                  value="ja"
                  defaultChecked={waarde('extern') === 'ja'}
                  key={staat.kenmerk}
                />
                <span>
                  Externe bijeenkomst
                  <small>
                    Bijvoorbeeld een receptie. Telt mee voor de bestuursleden (minimaal 3 per seizoen).
                  </small>
                </span>
              </label>
            </div>
          </Kaart>

          {/* Een eigen kaart met dezelfde titel als in het ontwerp; het label van het veld is er voor schermlezers. */}
          <Kaart titel="Belangrijk om te weten">
            <Tekstvak
              id="notitie"
              name="notitie"
              label="Belangrijk om te weten"
              labelVerborgen
              maxLength={TEKENS_NOTITIE}
              hulp="Vrij tekstveld, mag later worden aangevuld."
              defaultValue={waarde('notitie')}
              gewijzigd={isGewijzigd('notitie')}
              fout={fouten.notitie}
            />
          </Kaart>
        </>
      )}

      <Kaart titel="Rolbezetting">
        <Plekken
          key={staat.kenmerk}
          rollen={rollen}
          bestaand={plekken}
          beginWeggehaald={staat.waarden?.plekWeghalen}
          beginToegevoegd={staat.waarden?.plekToevoegen}
          beginKeuzes={staat.waarden?.plekKeuzes}
          kandidaten={kandidaten}
          afgemeld={afgemeld}
          eindverantwoordelijke={eindverantwoordelijke}
          gepubliceerd={gepubliceerd}
          oudPapier={oudPapier}
          nieuweActiviteit={activiteitId === null}
          fout={fouten.plekken}
        />
      </Kaart>

      {!afgelopen && (
        <>
          <Bak
            key={`bak-${staat.kenmerk}`}
            begin={bakUitTekst(staat.bak) ?? bak}
            raadsleden={raadsleden}
            leden={kandidaten.filter((kandidaat) => !kandidaat.extern).map(({ id, naam }) => ({ id, naam }))}
            fout={fouten.bak}
          />

          <Kaart titel="Afmelden">
            <div className={stijl.velden}>
              <Veld
                id="afmeld_deadline"
                name="afmeld_deadline"
                label="Afmeld-deadline Raad van Elf"
                type="datetime-local"
                hulp="Leeg: vrij afmelden tot het einde."
                defaultValue={waarde('afmeld_deadline')}
                gewijzigd={isGewijzigd('afmeld_deadline')}
                fout={fouten.afmeld_deadline}
              />
              <Veld
                id="min_aanwezigen"
                name="min_aanwezigen"
                label="Minimaal aanwezig"
                type="number"
                inputMode="numeric"
                min={0}
                hulp="Alleen voor de Raad van Elf, en alleen met een afmeld-deadline. 0 of leeg: geen minimum."
                defaultValue={waarde('min_aanwezigen')}
                gewijzigd={isGewijzigd('min_aanwezigen')}
                fout={fouten.min_aanwezigen}
              />
              <Veld
                id="afmeld_deadline_aanhang"
                name="afmeld_deadline_aanhang"
                label="Afmeld-deadline aanhang"
                type="datetime-local"
                hulp="Voor de aanhang van RV11 en bestuur. Daarna kunnen zij zich niet meer zelf afmelden. Leeg: geen deadline."
                defaultValue={waarde('afmeld_deadline_aanhang')}
                gewijzigd={isGewijzigd('afmeld_deadline_aanhang')}
                fout={fouten.afmeld_deadline_aanhang}
              />
            </div>
          </Kaart>
        </>
      )}
    </form>
  );
}

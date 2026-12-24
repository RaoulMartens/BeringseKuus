'use client';

// Het oud papier-schema importeren (bestuur): twee stappen in één onderdeel, omdat het bestand in de browser blijft.
//  1. het bestand kiezen (het laatste tabblad wordt gelezen); de controle (de proef van de database) volgt meteen;
//  2. de controle: per datum wie wordt ingedeeld, welke namen geen lid zijn (die worden externe helper), wat wordt overgeslagen. "Indelen" is uit zolang er een fout is: alles of niets.
// Zijn alle namen leden en klopt alles, dan wordt er meteen ingedeeld, zonder knop (bestuur, 7-12-2026). Is er iets te kiezen
// (een naam die geen lid is wordt een externe helper, een tikfout maakt dus een nieuwe helper), dan blijft het controlescherm met de knop.

import { useActionState, useEffect, useRef, useState, useTransition, type ChangeEvent } from 'react';

import { Kaart } from '@/components/kaart/kaart';
import { Knop } from '@/components/knop/knop';
import { Melding } from '@/components/melding/melding';
import {
  isSchemaFout,
  leesSchema,
  schemaDatumTekst,
  STATUS_TEKST,
  vertaalSchemafout,
  type SchemaControle,
  type SchemaRegel,
  type SchemaStandaard,
} from '@/lib/oudpapierimport';
import { leesXlsx, MAX_BESTAND, XlsxFout } from '@/lib/xlsx';

import { controleerSchema, deelSchemaIn, type SchemaStaat } from './acties';
import stijl from '../bulk.module.css';

const START: SchemaStaat = { melding: null };

export function Oudpapierimport() {
  const [leesFout, setLeesFout] = useState<string | null>(null);
  const [bestandsnaam, setBestandsnaam] = useState('');
  const [regels, setRegels] = useState<SchemaRegel[] | null>(null);
  const [controle, setControle] = useState<SchemaControle | null>(null);
  const [standaard, setStandaard] = useState<SchemaStandaard | null>(null);
  const [bezig, start] = useTransition();
  const [staat, voerUit] = useActionState<SchemaStaat, FormData>(deelSchemaIn, START);
  const formulier = useRef<HTMLFormElement>(null);
  const verstuurd = useRef(false);

  // Klopt alles en zijn alle namen leden, dan is er niets te beslissen: meteen indelen, zonder knop.
  useEffect(() => {
    if (!controle || verstuurd.current) return;
    if (controle.fouten === 0 && controle.toevoegen > 0 && controle.nieuweHelpers.length === 0) {
      verstuurd.current = true;
      formulier.current?.requestSubmit();
    }
  }, [controle]);

  async function kiesBestand(gebeurtenis: ChangeEvent<HTMLInputElement>) {
    const bestand = gebeurtenis.target.files?.[0];
    if (!bestand) return;
    setLeesFout(null);
    verstuurd.current = false;
    if (!/\.xlsx$/i.test(bestand.name)) return setLeesFout('Dit is geen Excel-bestand (.xlsx).');
    if (bestand.size > MAX_BESTAND) return setLeesFout('Dit bestand is te groot om te lezen (hooguit 1 MB).');
    try {
      const rijen = await leesXlsx(new Uint8Array(await bestand.arrayBuffer()), { blad: 'laatste' });
      const uitkomst = leesSchema(rijen, new Date());
      if (isSchemaFout(uitkomst)) return setLeesFout(vertaalSchemafout(uitkomst));
      start(async () => {
        const antwoord = await controleerSchema(uitkomst.regels);
        if (!antwoord.controle) return setLeesFout(antwoord.melding);
        setRegels(uitkomst.regels);
        setStandaard(uitkomst.standaard);
        setControle(antwoord.controle);
        setBestandsnaam(bestand.name);
      });
    } catch (e) {
      setLeesFout(
        e instanceof XlsxFout && e.code === 'macro'
          ? 'Dit bestand heeft macro’s. Sla het op als gewoon Excel-bestand (.xlsx).'
          : 'Dit bestand is niet te lezen. Open het in Excel, sla het opnieuw op en probeer het nog eens.',
      );
    }
  }

  function terug() {
    setRegels(null);
    setControle(null);
    setLeesFout(null);
  }

  if (!regels || !controle) {
    return (
      <div className={stijl.stap}>
        <Kaart
          titel="Het rooster"
          ondertitel="Het Excel-bestand met de datums bovenaan (vanaf kolom C), de voornaam in kolom A, de achternaam in kolom B en een x waar iemand aan de beurt is. Het jaar staat in cel A2. Het laatste tabblad wordt gelezen."
        >
          <label className={stijl.bestandsveld}>
            <span className={stijl.bestandslabel}>
              {bezig ? 'Bezig met controleren…' : 'Kies je Excel-bestand'}
            </span>
            <input
              type="file"
              accept=".xlsx"
              className={stijl.bestand}
              onChange={kiesBestand}
              disabled={bezig}
            />
          </label>
          <p className={stijl.bestandshulp}>
            Zijn alle namen leden, dan worden ze meteen ingedeeld. Staat er een naam bij die geen lid is, dan
            zie je eerst wat er zou gebeuren. Dagen die nog geen activiteit hebben, worden aangemaakt als
            concept; namen die geen lid zijn, worden externe helper.
          </p>
          {leesFout && (
            <Melding soort="fout" rol="alert">
              {leesFout}
            </Melding>
          )}
        </Kaart>
      </div>
    );
  }

  // Per datum de namen die worden ingedeeld.
  const perDatum = new Map<string, { naam: string; nieuw: boolean }[]>();
  for (const r of controle.regels) {
    if ((r.status !== 'toevoegen' && r.status !== 'nieuwe_helper') || !r.datum) continue;
    const lijst = perDatum.get(r.datum) ?? [];
    lijst.push({ naam: `${r.voornaam} ${r.achternaam}`.trim(), nieuw: r.status === 'nieuwe_helper' });
    perDatum.set(r.datum, lijst);
  }
  const overgeslagen = controle.regels.filter(
    (r) => r.status !== 'toevoegen' && r.status !== 'nieuwe_helper',
  );
  const heeftFout = controle.fouten > 0;

  return (
    <form action={voerUit} ref={formulier} className={stijl.stap}>
      <input type="hidden" name="regels" value={JSON.stringify(regels)} />
      <input type="hidden" name="standaard" value={JSON.stringify(standaard)} />
      <p className={stijl.bestandsnaam}>
        <strong>{bestandsnaam}</strong>
        <Knop soort="tekst" onClick={terug}>
          Ander bestand kiezen
        </Knop>
      </p>
      {staat.melding && (
        <Melding soort="fout" rol="alert">
          {staat.melding}
        </Melding>
      )}
      <Melding soort={heeftFout ? 'let-op' : 'info'}>
        <strong>
          {controle.toevoegen === 1 ? '1 indeling' : `${controle.toevoegen} indelingen`} op{' '}
          {perDatum.size === 1 ? '1 dag' : `${perDatum.size} dagen`}.
        </strong>{' '}
        {controle.overgeslagen > 0 &&
          `${controle.overgeslagen} ${controle.overgeslagen === 1 ? 'regel wordt' : 'regels worden'} overgeslagen. `}
        {controle.nieuweHelpers.length > 0 &&
          `${controle.nieuweHelpers.length} ${controle.nieuweHelpers.length === 1 ? 'naam is' : 'namen zijn'} geen lid en ${controle.nieuweHelpers.length === 1 ? 'wordt een externe helper' : 'worden externe helpers'}.`}
      </Melding>

      {standaard && (standaard.starttijd || standaard.locatie) && (
        <Melding soort="info">
          Uit de kop van het bestand:{' '}
          <strong>
            {[
              standaard.starttijd && `aanvang ${standaard.starttijd}`,
              standaard.locatie && `bij ${standaard.locatie}`,
            ]
              .filter(Boolean)
              .join(' ')}
          </strong>
          . Dat wordt ingevuld bij komende oud-papierconcepten die het nog missen.
        </Melding>
      )}

      {[...perDatum.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([datum, namen]) => (
          <Kaart key={datum} titel={schemaDatumTekst(datum)} label>
            <ul className={stijl.schemanamen}>
              {namen.map((n) => (
                <li key={n.naam}>
                  {n.naam}
                  {n.nieuw && <span className={stijl.schemahulp}> · geen lid, wordt externe helper</span>}
                </li>
              ))}
            </ul>
          </Kaart>
        ))}

      {overgeslagen.length > 0 && (
        <Kaart titel={`Wordt overgeslagen (${overgeslagen.length})`} label>
          <ul className={stijl.schemanamen}>
            {overgeslagen.map((r) => (
              <li key={r.regel}>
                Regel {r.regel}: {`${r.voornaam} ${r.achternaam}`.trim() || 'zonder naam'}
                {r.datum ? ` (${schemaDatumTekst(r.datum)})` : ''}{' '}
                <span className={stijl.schemahulp}>· {STATUS_TEKST[r.status]}</span>
              </li>
            ))}
          </ul>
        </Kaart>
      )}

      <div className={stijl.voet}>
        <p className={stijl.aantal}>
          <strong>{controle.toevoegen === 1 ? '1 indeling' : `${controle.toevoegen} indelingen`}</strong>
          <span>Leden zien niets zolang de activiteit een concept is.</span>
        </p>
        <Knop type="submit" soort="positief" disabled={heeftFout || controle.toevoegen === 0}>
          Indelen
        </Knop>
      </div>
    </form>
  );
}

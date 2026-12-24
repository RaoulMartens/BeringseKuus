import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { Kaart } from '@/components/kaart/kaart';
import { Knop } from '@/components/knop/knop';
import { Melding } from '@/components/melding/melding';
import { Schermkader } from '@/components/schermkader/schermkader';
import { eisBeheer } from '@/lib/beheer';
import { leesAanvullen, schemaDatumTekst } from '@/lib/oudpapierimport';
import { maakSupabase } from '@/lib/supabase/server';

import stijl from '../../bulk.module.css';
import { vulPlekkenAan } from '../acties';

export const metadata: Metadata = { title: 'Oud papier aanvullen – Ledenplatform' };

/**
 * Lege plekken bij oud papier aanvullen (bestuur, 7-12-2026): na het rooster uit Excel staan er nog dagen zonder namen. Dit scherm toont het voorstel
 * (de proef van oud_papier_aanvullen, schrijft niets): per dag wie de minste diensten heeft dit seizoen. Pas de knop schrijft, en het blijven concepten.
 */
export default async function OudPapierAanvullen({
  searchParams,
}: {
  searchParams: Promise<{ mislukt?: string | string[] }>;
}) {
  await eisBeheer();
  const mislukt = (await searchParams).mislukt !== undefined;
  const { data, error } = await (await maakSupabase()).rpc('oud_papier_aanvullen', { p_proef: true });
  if (error) {
    console.error(`aanvullen niet te lezen: ${error.code ?? error.message}`);
    if (error.code === 'BK001' && error.message === 'geen_admin') redirect('/beheer');
    throw new Error('aanvullen niet te lezen');
  }
  const voorstel = leesAanvullen(data);
  if (!voorstel) throw new Error('aanvullen niet te lezen');

  const perDatum = new Map<string, string[]>();
  for (const r of voorstel.regels) perDatum.set(r.datum, [...(perDatum.get(r.datum) ?? []), r.naam]);

  return (
    <Schermkader
      actief="beheer"
      titel="Oud papier aanvullen"
      terug={{ href: '/beheer/activiteiten/bulk/oud-papier', tekst: 'Terug naar het rooster importeren' }}
    >
      <div className={stijl.stap}>
        {mislukt && (
          <Melding soort="fout" rol="alert">
            Het is niet gelukt. Probeer het nog eens; blijft het misgaan, laat het dan weten.
          </Melding>
        )}
        {voorstel.aantal === 0 && voorstel.gegevens === 0 ? (
          <Melding soort="info">
            <strong>Er is niets om aan te vullen.</strong> Alle komende oud-papierdagen die nog een concept
            zijn, hebben al iemand op elke plek
            {voorstel.zonderLid > 0
              ? `, behalve ${voorstel.zonderLid === 1 ? '1 plek waar' : `${voorstel.zonderLid} plekken waar`} geen lid voor past (iedereen staat er al of heeft de dag ervoor of erna dienst).`
              : '.'}
          </Melding>
        ) : (
          <>
            <Melding soort="info">
              {voorstel.gegevens > 0 && (
                <>
                  <strong>
                    {voorstel.gegevens === 1 ? '1 dag krijgt' : `${voorstel.gegevens} dagen krijgen`} tijden,
                    locatie en plekken
                  </strong>{' '}
                  van de dichtstbijzijnde oud-papierdag met tijd en locatie op dezelfde weekdag.{' '}
                </>
              )}
              {voorstel.aantal > 0 && (
                <>
                  <strong>
                    {voorstel.aantal === 1 ? '1 plek wordt' : `${voorstel.aantal} plekken worden`} aangevuld.
                  </strong>{' '}
                  Per plek komt het lid dat dit seizoen de minste diensten heeft; niemand krijgt de dag voor
                  of na een andere oud-papierdag.
                </>
              )}{' '}
              Je kunt het daarna per activiteit nog aanpassen.
              {voorstel.zonderLid > 0 &&
                ` ${voorstel.zonderLid === 1 ? '1 plek blijft leeg' : `${voorstel.zonderLid} plekken blijven leeg`}: er is geen lid dat past.`}
            </Melding>
            {[...perDatum.entries()]
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([datum, namen]) => (
                <Kaart key={datum} titel={schemaDatumTekst(datum)} label>
                  <ul className={stijl.schemanamen}>
                    {namen.map((naam) => (
                      <li key={naam}>{naam}</li>
                    ))}
                  </ul>
                </Kaart>
              ))}
            <form action={vulPlekkenAan} className={stijl.voet}>
              <p className={stijl.aantal}>
                <strong>
                  {voorstel.aantal === 1 ? '1 plek' : `${voorstel.aantal} plekken`}
                  {voorstel.gegevens > 0 &&
                    `, ${voorstel.gegevens === 1 ? '1 dag' : `${voorstel.gegevens} dagen`} met gegevens`}
                </strong>
                <span>Leden zien niets zolang de activiteit een concept is.</span>
              </p>
              <Knop type="submit" soort="positief">
                Aanvullen
              </Knop>
            </form>
          </>
        )}
      </div>
    </Schermkader>
  );
}

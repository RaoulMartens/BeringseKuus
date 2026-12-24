'use client';

// De lijst waaruit een lid kiest wie zijn dienst overneemt (UC-002 stap 3 en 4). Bovenaan staat wie kan; een naam is een link naar de
// bevestiging. Wie niet kan, staat ingeklapt eronder, per reden. Zoekt het lid op een naam, dan staat ook wie niet kan er meteen
// bij, met de reden. Zonder JavaScript werken de lijst en het uitklappen gewoon; alleen zoeken doet dan niets. De lijst is
// voorlichting: wat kan en niet kan, beslist de database bij het bevestigen (ruil_dienst).

import Link from 'next/link';
import { useId, useState } from 'react';

import { Icoon } from '@/components/icoon/icoon';
import { bevestigHref, groepeerVervangers, redenTekst, type Taak, type Vervanger } from '@/lib/ruilen';

import stijl from './vervangerkeuze.module.css';

export function Vervangerkeuze({
  vervangers,
  activiteitId,
  taak,
}: {
  vervangers: Vervanger[];
  activiteitId: string;
  taak: Taak;
}) {
  const [zoek, zetZoek] = useState('');
  const id = useId();
  const gezocht = zoek.trim() !== '';
  const { kunnen, kunnenNiet, redenen } = groepeerVervangers(vervangers, zoek);
  const niemand = kunnen.length === 0 && kunnenNiet.length === 0;

  return (
    <div className={stijl.keuze}>
      <label>
        <span className={stijl.alleenVoorlezen}>Zoek op naam</span>
        <input
          type="search"
          className={stijl.zoek}
          value={zoek}
          onChange={(e) => zetZoek(e.target.value)}
          placeholder="Typ een naam…"
          autoComplete="off"
        />
      </label>
      <p className={niemand ? stijl.niemand : stijl.alleenVoorlezen} role="status">
        {niemand
          ? 'Niemand gevonden.'
          : gezocht
            ? `${kunnen.length} ${kunnen.length === 1 ? 'kan' : 'kunnen'} overnemen, ${kunnenNiet.length} niet.`
            : ''}
      </p>
      {kunnen.length > 0 && (
        <div>
          <h2 id={`${id}-kan`} className={stijl.kop}>
            {kunnen.length === 1 ? 'Kan' : 'Kunnen'} overnemen ({kunnen.length})
          </h2>
          <ul className={stijl.lijst} aria-labelledby={`${id}-kan`}>
            {kunnen.map((v) => (
              <li key={v.id}>
                {/* Niet vooraf laden: anders vraagt de lijst voor elke naam in beeld de bevestiging op. */}
                <Link href={bevestigHref(activiteitId, v.id, taak)} prefetch={false} className={stijl.rij}>
                  <span className={stijl.naam}>{v.naam}</span>
                  <Icoon naam="chevron-rechts" className={stijl.chevron} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {gezocht && kunnenNiet.length > 0 && (
        <div>
          <h2 id={`${id}-niet`} className={stijl.kop}>
            {kunnenNiet.length === 1 ? 'Kan' : 'Kunnen'} niet ({kunnenNiet.length})
          </h2>
          <ul className={stijl.lijst} aria-labelledby={`${id}-niet`}>
            {kunnenNiet.map((v) => (
              <li key={v.id} className={[stijl.rij, stijl.uit].join(' ')}>
                <span className={stijl.naam}>{v.naam}</span>
                <span>{redenTekst(v.reden)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!gezocht && kunnenNiet.length > 0 && (
        <details className={stijl.kunnenNiet}>
          <summary className={stijl.samenvatting}>
            {kunnenNiet.length === 1 ? 'Kan' : 'Kunnen'} niet ({kunnenNiet.length})
            <Icoon naam="chevron-omlaag" className={stijl.chevron} />
          </summary>
          <dl className={stijl.redenen}>
            {redenen.map((groep) => (
              <div key={groep.reden}>
                <dt>
                  {groep.reden} ({groep.namen.length})
                </dt>
                <dd>{groep.namen.join(', ')}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </div>
  );
}

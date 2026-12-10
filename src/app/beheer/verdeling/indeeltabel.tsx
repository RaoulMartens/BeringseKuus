'use client';

// De tabel van "Diensten en afmeldingen": zoeken op naam, filteren op groep en sorteren op elke kolom, zonder de pagina te herladen. De
// rijen komen van de server; dit is alleen de weergave. Een rij opent het lid (de naam is de link, de hele rij is klikbaar). De groepen staan
// onder de naam, niet in een eigen kolom: zo past de tabel in de hoofdkolom en zijn alle rijen even hoog.

import Link from 'next/link';
import { useState } from 'react';

import { dagTekst, korteDatum } from '@/lib/programma';
import { apartTekst, sorteerIndeeltabel, type IndeelKolom, type IndeelRij } from '@/lib/verdeling';

import stijl from './verdeling.module.css';

const KOLOMMEN: { kolom: IndeelKolom; kop: string; getal?: boolean; breed?: boolean }[] = [
  { kolom: 'naam', kop: 'Naam' },
  { kolom: 'diensten', kop: 'Diensten', getal: true },
  { kolom: 'afgemeld', kop: 'Afgemeld', getal: true },
  { kolom: 'laatste', kop: 'Laatste dienst', breed: true },
  { kolom: 'volgende', kop: 'Volgende dienst', breed: true },
];

/** "za 6 feb", of een streepje als er geen dienst is. */
function datum(waarde: string | null): string {
  return waarde ? `${dagTekst(waarde).weekdag} ${korteDatum(waarde)}` : '–';
}

function Getal({ aantal, soort }: { aantal: number; soort: 'dienst' | 'af' }) {
  const klasse = aantal === 0 ? stijl.nul : soort === 'dienst' ? stijl.dienst : stijl.af;
  return <span className={`${stijl.pil} ${klasse}`}>{aantal}</span>;
}

export function Indeeltabel({ rijen, groepen }: { rijen: IndeelRij[]; groepen: string[] }) {
  const [zoek, setZoek] = useState('');
  const [groep, setGroep] = useState('');
  const [sortering, setSortering] = useState<{ kolom: IndeelKolom; oplopend: boolean }>({
    kolom: 'diensten',
    oplopend: true,
  });

  const gezocht = zoek.trim().toLowerCase();
  const zichtbaar = sorteerIndeeltabel(
    rijen.filter(
      (rij) =>
        (!gezocht || rij.naam.toLowerCase().includes(gezocht)) && (!groep || rij.groepen.includes(groep)),
    ),
    sortering.kolom,
    sortering.oplopend,
  );

  function sorteer(kolom: IndeelKolom) {
    setSortering((huidig) =>
      huidig.kolom === kolom
        ? { kolom, oplopend: !huidig.oplopend }
        : // Getallen en namen beginnen bij de minste; een datum bij de vroegste.
          { kolom, oplopend: true },
    );
  }

  return (
    <section className={stijl.kaart} aria-label="Alle leden met hun diensten en afmeldingen dit seizoen">
      <div className={stijl.filters}>
        <input
          type="search"
          className={stijl.zoek}
          placeholder="Zoek een lid…"
          aria-label="Zoek een lid"
          autoComplete="off"
          value={zoek}
          onChange={(e) => setZoek(e.target.value)}
        />
        {groepen.length > 0 && (
          <select
            className={stijl.groep}
            aria-label="Groep"
            value={groep}
            onChange={(e) => setGroep(e.target.value)}
          >
            <option value="">Alle groepen</option>
            {groepen.map((naam) => (
              <option key={naam} value={naam}>
                {naam}
              </option>
            ))}
          </select>
        )}
      </div>
      {zichtbaar.length === 0 ? (
        <p className={stijl.leeg}>Geen lid gevonden.</p>
      ) : (
        <div className={stijl.schuif}>
          <table className={stijl.tabel}>
            <thead>
              <tr>
                {KOLOMMEN.map(({ kolom, kop, getal, breed }) => {
                  const actief = sortering.kolom === kolom;
                  return (
                    <th
                      key={kolom}
                      scope="col"
                      className={[getal ? stijl.getal : undefined, breed ? stijl.breed : undefined]
                        .filter(Boolean)
                        .join(' ')}
                      aria-sort={actief ? (sortering.oplopend ? 'ascending' : 'descending') : undefined}
                    >
                      <button type="button" className={stijl.sorteer} onClick={() => sorteer(kolom)}>
                        {kop}
                        {actief && <span aria-hidden="true">{sortering.oplopend ? ' ↑' : ' ↓'}</span>}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {zichtbaar.map((rij) => {
                const onder = [rij.groepen.join(', '), apartTekst(rij)].filter(Boolean).join(' · ');
                return (
                  <tr key={rij.lidId}>
                    <td>
                      <Link href={`/beheer/leden/${rij.lidId}`} className={stijl.naam}>
                        {rij.naam}
                      </Link>
                      {onder && <span className={stijl.onder}>{onder}</span>}
                    </td>
                    <td className={stijl.getal}>
                      <Getal aantal={rij.diensten} soort="dienst" />
                    </td>
                    <td className={stijl.getal}>
                      <Getal aantal={rij.afgemeld} soort="af" />
                    </td>
                    <td className={stijl.breed}>{datum(rij.laatste)}</td>
                    <td className={stijl.breed}>{datum(rij.volgende)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

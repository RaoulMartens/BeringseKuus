'use client';

// De lijst om afmeldingen bij te werken (bestuur): een rij per lid, een tik zet of haalt de afmelding weg en gaat meteen naar de database. Zelfde vorm als de lijst van de
// aanwezigheid. Wie een plek heeft, kan niet worden afgemeld: dat vakje staat uit, met de plek eronder. Valt een tik mis, dan springt het vinkje terug en staat de reden erboven.

import { useState } from 'react';

import { Kaart } from '@/components/kaart/kaart';
import { Melding } from '@/components/melding/melding';
import { Veld } from '@/components/veld/veld';
import { telAfgemeld, type LidAfmelding } from '@/lib/afmeldingenbeheer';

import stijl from '../aanwezigheid/aanwezigheid.module.css';
import { zetAfmelding } from './acties';

function naam(l: LidAfmelding): string {
  return `${l.voornaam} ${l.achternaam}`.trim();
}

export function Afmeldingenlijst({
  activiteitId,
  leden: begin,
}: {
  activiteitId: string;
  leden: LidAfmelding[];
}) {
  const [leden, setLeden] = useState(begin);
  const [alleenAfgemeld, setAlleenAfgemeld] = useState(false);
  const [zoek, setZoek] = useState('');
  const [melding, setMelding] = useState<string | null>(null);

  const totaal = leden.length;
  const afgemeld = telAfgemeld(leden);
  const zichtbaar = leden.filter((l) => {
    if (alleenAfgemeld && !l.afgemeld) return false;
    const q = zoek.trim().toLowerCase();
    return q === '' || naam(l).toLowerCase().includes(q);
  });

  async function wissel(lid: LidAfmelding, nu: boolean) {
    setMelding(null);
    const zet = (waarde: boolean) =>
      setLeden((lijst) => lijst.map((l) => (l.lidId === lid.lidId ? { ...l, afgemeld: waarde } : l)));
    zet(nu);
    const uitkomst = await zetAfmelding({ activiteitId, lidId: lid.lidId, afgemeld: nu });
    if (!uitkomst.ok) {
      zet(!nu);
      setMelding(uitkomst.melding);
    }
  }

  return (
    <div className={stijl.scherm}>
      <Kaart>
        <p className={stijl.groot} aria-live="polite">
          <strong>{afgemeld}</strong> afgemeld
        </p>
        <p className={stijl.hulp}>
          Vink aan wie zich heeft afgemeld; {totaal - afgemeld} van de {totaal} leden komen. Wie een plek
          heeft, haal je eerst van zijn plek in de indeling.
        </p>
      </Kaart>
      {melding && (
        <Melding soort="fout" rol="alert">
          {melding}
        </Melding>
      )}
      <div className={stijl.filter}>
        <Veld
          id="zoek"
          type="search"
          label="Zoek een naam"
          autoComplete="off"
          value={zoek}
          onChange={(e) => setZoek(e.target.value)}
        />
        <button
          type="button"
          className={[stijl.pil, alleenAfgemeld ? stijl.pilActief : undefined].filter(Boolean).join(' ')}
          aria-pressed={alleenAfgemeld}
          onClick={() => setAlleenAfgemeld((v) => !v)}
        >
          Alleen afgemeld <span className={stijl.tel}>{afgemeld}</span>
        </button>
      </div>
      <Kaart lijst>
        {zichtbaar.length === 0 ? (
          <p className={stijl.leeg}>{alleenAfgemeld ? 'Niemand is afgemeld.' : 'Niemand gevonden.'}</p>
        ) : (
          <ul className={stijl.lijst}>
            {zichtbaar.map((l) => (
              <li key={l.lidId}>
                <label className={stijl.rij}>
                  <input
                    type="checkbox"
                    className={stijl.vak}
                    checked={l.afgemeld}
                    disabled={l.plek !== '' && !l.afgemeld}
                    onChange={(e) => void wissel(l, e.target.checked)}
                  />
                  <span className={stijl.tekst}>
                    <strong className={stijl.naam}>{naam(l)}</strong>
                    <span className={stijl.onder}>
                      {l.afgemeld ? 'afgemeld' : l.plek ? `heeft een plek: ${l.plek}` : ''}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </Kaart>
    </div>
  );
}

'use client';

// De lijst om aan te vinken (bestuur): een grote rij per persoon, een tik zet het vinkje en gaat meteen naar de database. Gemaakt voor een telefoon bij de bus: de teller staat bovenaan
// ("23 van 27"), met "Nog niet aangevinkt" als filter, zodat je ziet wie er nog mist. Valt een tik mis, dan springt het vinkje terug en staat de reden erboven.

import { useState } from 'react';

import { Kaart } from '@/components/kaart/kaart';
import { Melding } from '@/components/melding/melding';
import { Veld } from '@/components/veld/veld';
import {
  MOMENT_LABEL,
  momentUitleg,
  persoonNaam,
  telAangevinkt,
  telTekst,
  type Moment,
  type Persoon,
} from '@/lib/aanwezigheid';

import { zetAanwezig } from './acties';
import stijl from './aanwezigheid.module.css';

export function Aanwezigheidslijst({
  activiteitId,
  momenten,
  personen: begin,
}: {
  activiteitId: string;
  momenten: Moment[];
  personen: Persoon[];
}) {
  const [personen, setPersonen] = useState(begin);
  const [moment, setMoment] = useState<Moment>(momenten[0] ?? 'aanwezig');
  const [alleenOpen, setAlleenOpen] = useState(false);
  const [zoek, setZoek] = useState('');
  const [melding, setMelding] = useState<string | null>(null);

  const totaal = personen.length;
  const aangevinkt = telAangevinkt(personen, moment);
  const zichtbaar = personen.filter((p) => {
    if (alleenOpen && p.aangevinkt[moment]) return false;
    const q = zoek.trim().toLowerCase();
    return q === '' || persoonNaam(p).toLowerCase().includes(q);
  });

  async function wissel(persoon: Persoon, nu: boolean) {
    setMelding(null);
    const zet = (waarde: boolean) =>
      setPersonen((lijst) =>
        lijst.map((p) =>
          p.lidId === persoon.lidId ? { ...p, aangevinkt: { ...p.aangevinkt, [moment]: waarde } } : p,
        ),
      );
    zet(nu);
    const uitkomst = await zetAanwezig({ activiteitId, lidId: persoon.lidId, moment, aanwezig: nu });
    if (!uitkomst.ok) {
      zet(!nu);
      setMelding(uitkomst.melding);
    }
  }

  return (
    <div className={stijl.scherm}>
      {momenten.length > 1 && (
        <div className={stijl.pillen} role="group" aria-label="Moment">
          {momenten.map((m) => (
            <button
              key={m}
              type="button"
              className={[stijl.pil, m === moment ? stijl.pilActief : undefined].filter(Boolean).join(' ')}
              aria-pressed={m === moment}
              onClick={() => setMoment(m)}
            >
              {MOMENT_LABEL[m]} <span className={stijl.tel}>{telAangevinkt(personen, m)}</span>
            </button>
          ))}
        </div>
      )}
      <Kaart>
        <p className={stijl.groot} aria-live="polite">
          <strong>{aangevinkt}</strong> van {totaal}
        </p>
        <p className={stijl.hulp}>
          {momentUitleg(moment)}. {telTekst(aangevinkt, totaal)}.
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
          className={[stijl.pil, alleenOpen ? stijl.pilActief : undefined].filter(Boolean).join(' ')}
          aria-pressed={alleenOpen}
          onClick={() => setAlleenOpen((v) => !v)}
        >
          Nog niet aangevinkt <span className={stijl.tel}>{totaal - aangevinkt}</span>
        </button>
      </div>
      <Kaart lijst>
        {zichtbaar.length === 0 ? (
          <p className={stijl.leeg}>{alleenOpen ? 'Iedereen is aangevinkt.' : 'Niemand gevonden.'}</p>
        ) : (
          <ul className={stijl.lijst}>
            {zichtbaar.map((p) => (
              <li key={p.lidId}>
                <label className={stijl.rij}>
                  <input
                    type="checkbox"
                    className={stijl.vak}
                    checked={p.aangevinkt[moment]}
                    onChange={(e) => void wissel(p, e.target.checked)}
                  />
                  <span className={stijl.tekst}>
                    <strong className={stijl.naam}>{persoonNaam(p)}</strong>
                    <span className={stijl.onder}>
                      {[p.rol, p.extern ? 'van buiten de vereniging' : ''].filter(Boolean).join(' · ')}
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

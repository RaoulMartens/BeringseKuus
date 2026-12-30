import Link from 'next/link';

import { Icoon } from '@/components/icoon/icoon';
import { Kaart } from '@/components/kaart/kaart';
import { rolLabel } from '@/lib/rollen';
import { korteDatum } from '@/lib/programma';
import type { LidActiviteit, LidPlek, Seizoensoverzicht } from '@/lib/verdeling';

import stijl from './seizoenkaart.module.css';

function Rijen({ rijen }: { rijen: readonly (LidActiviteit | LidPlek)[] }) {
  return (
    <ul className={stijl.lijst}>
      {rijen.map((rij, i) => {
        const delen = [korteDatum(rij.datum)];
        if ('rol' in rij) delen.push(rolLabel(rij.rol).toLowerCase());
        if (rij.status === 'concept') delen.push('concept');
        return (
          <li key={`${rij.activiteitId}-${i}`}>
            <Link href={`/beheer/activiteiten/${rij.activiteitId}`} className={stijl.rij}>
              <span className={stijl.tekst}>
                <strong className={stijl.naam}>{rij.naam}</strong>
                <span className={stijl.onder}>{delen.join(' · ')}</span>
              </span>
              <Icoon naam="chevron-rechts" className={stijl.chevron} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Wat er achter de getallen van "Diensten en afmeldingen" zit (UC-012, 30-12-2026): links de diensten van dit seizoen, komend eerst en
 * daaronder wat geweest is, rechts de afmeldingen. Komende plekken die niet als dienst tellen staan eronder, zodat ze niet verdwijnen.
 */
export function Seizoenkaart({ titel, overzicht }: { titel: string; overzicht: Seizoensoverzicht }) {
  const { aantal, komend, geweest, overig, afgemeld } = overzicht;
  return (
    <Kaart titel={titel} label>
      <div className={stijl.houder}>
        <div className={stijl.kolommen}>
          <div>
            <h3 className={stijl.kop}>
              <strong>{aantal}</strong> {aantal === 1 ? 'dienst' : 'diensten'}
            </h3>
            {komend.length > 0 && <Rijen rijen={komend} />}
            {geweest.length > 0 && (
              <>
                <h4 className={stijl.tussen}>Geweest</h4>
                <Rijen rijen={geweest} />
              </>
            )}
            {overig.length > 0 && (
              <>
                <h4 className={stijl.tussen}>Ook ingedeeld, telt hier niet mee</h4>
                <Rijen rijen={overig} />
              </>
            )}
          </div>
          <div>
            <h3 className={stijl.kop}>
              <strong>{afgemeld.length}</strong> {afgemeld.length === 1 ? 'afmelding' : 'afmeldingen'}
            </h3>
            {afgemeld.length > 0 && <Rijen rijen={afgemeld} />}
          </div>
        </div>
      </div>
    </Kaart>
  );
}

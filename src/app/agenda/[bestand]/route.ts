// De agenda-feed (UC-008, R24): /agenda/<token>.ics, met ?wat=diensten voor alleen je eigen diensten. Een agenda-app haalt hem zelf op,
// zonder sessie: het token is de toegang. De lessen uit proefroute 1 (Fase-0-plan 4):
//
// - ook over http (besluit 10-12-2026): de Android-knop geeft Google een webcal://-link en Google haalt die over http op; https in die
//   link weigert Google. Afweging: wie het verkeer tussen agenda-app en Cloudflare afluistert, ziet het token en daarmee de alleen-lezen feed van
//   één lid; een nieuwe link maken zet dat recht. De rest van de site blijft https-only (middleware);
// - niets loggen (het token staat in de URL; Workers Logs staan uit, docs/hosting.md);
// - een onbekend of vreemd token geeft altijd dezelfde 404, zodat niemand kan afleiden welke tokens bestaan;
// - een storing van de database geeft 503, niet 404: anders gooit een agenda-app alle afspraken weg;
// - het token gaat met POST naar de database (rpc), nooit in de query-string van de API.

import { maakAfspraak, leesFeed } from '@/lib/agenda/feed';
import { maakAgenda } from '@/lib/agenda/ics';
import { maakAnoniemeSupabase } from '@/lib/supabase/anoniem';

const TEKST = { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'private, no-store' };

const NIET_GEVONDEN = (): Response => new Response('Niet gevonden', { status: 404, headers: TEKST });
const STORING = (): Response =>
  new Response('Even niet beschikbaar', { status: 503, headers: { ...TEKST, 'Retry-After': '600' } });

export async function GET(
  aanvraag: Request,
  { params }: { params: Promise<{ bestand: string }> },
): Promise<Response> {
  const { bestand } = await params;
  const url = new URL(aanvraag.url);
  if (!bestand.endsWith('.ics')) return NIET_GEVONDEN();
  const token = bestand.slice(0, -'.ics'.length);
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) return NIET_GEVONDEN();
  const alleenDiensten = url.searchParams.get('wat') === 'diensten';

  const supabase = maakAnoniemeSupabase();
  const { data, error } = await supabase.rpc('agenda_feed', {
    p_token: token,
    p_alleen_diensten: alleenDiensten,
  });
  if (error) return STORING();
  const feed = leesFeed(data);
  if (!feed.gevonden) return NIET_GEVONDEN();

  const agenda = maakAgenda(
    alleenDiensten ? 'Mijn diensten (ledenplatform)' : 'Activiteiten (ledenplatform)',
    feed.activiteiten.map((rij) => maakAfspraak(rij, url.origin)),
    new Date(),
  );
  return new Response(agenda, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      // Persoonlijk per lid: nooit in een gedeelde cache.
      'Cache-Control': 'private, no-store',
      'Content-Disposition': 'inline; filename="agenda.ics"',
    },
  });
}

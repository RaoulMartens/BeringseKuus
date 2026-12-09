// Supabase zonder sessie, voor de agenda-feed (UC-008): een agenda-app heeft geen cookie, het token in de link is de toegang. Deze
// client kan alleen wat anon mag: in public alleen agenda_feed (de rechtentest bewaakt dat).

import { createClient } from '@supabase/supabase-js';

import { verplicht } from '@/lib/omgeving';

import type { Database } from './database.types';

export function maakAnoniemeSupabase() {
  return createClient<Database>(verplicht('SUPABASE_URL'), verplicht('SUPABASE_PUBLISHABLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

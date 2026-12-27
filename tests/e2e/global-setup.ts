/**
 * Avant les tests E2E : remet à zéro les compteurs anti-abus sur la base
 * LOCALE uniquement (sinon la limite de 5 demandes / heure bloque les tests).
 */
import { createClient } from '@supabase/supabase-js';
import { loadLocalEnv } from '../support/env';

export default async function globalSetup() {
  if (!loadLocalEnv()) return;
  const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  await db.from('login_attempts').delete().gte('id', 0);
}

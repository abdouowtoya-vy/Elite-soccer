/**
 * Client Supabase « service_role » : UNIQUEMENT côté serveur.
 * Il contourne le RLS ; toutes les autorisations sont vérifiées par le code
 * serveur avant chaque appel.
 */
import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '@/lib/env';

let client: SupabaseClient | null = null;

export function serviceClient(): SupabaseClient {
  client ??= createClient(env.supabaseUrl(), env.supabaseServiceKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}

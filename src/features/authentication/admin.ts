/**
 * Autorisation de l'espace admin, vérifiée côté serveur à chaque page et
 * à chaque API : session Supabase valide ET compte présent dans admin_users.
 */
import 'server-only';
import { redirect } from 'next/navigation';
import { authClient } from '@/lib/supabase/server';
import { serviceClient } from '@/lib/supabase/admin';

export interface AdminUser { id: string; email: string }

export async function currentAdmin(): Promise<AdminUser | null> {
  const supabase = await authClient();
  const { data, error } = await supabase.auth.getUser(); // vérifié par le serveur Auth
  if (error || !data.user) return null;
  const { data: row } = await serviceClient().from('admin_users').select('user_id').eq('user_id', data.user.id).maybeSingle();
  return row ? { id: data.user.id, email: data.user.email ?? '' } : null;
}

/** À appeler en tête de chaque page admin. */
export async function requireAdmin(): Promise<AdminUser> {
  const admin = await currentAdmin();
  if (!admin) redirect('/admin/login');
  return admin;
}

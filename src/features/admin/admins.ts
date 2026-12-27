/**
 * Comptes administrateurs : liste, ajout, suppression.
 * Un compte = un utilisateur Supabase Auth + une ligne dans admin_users.
 */
import 'server-only';
import { serviceClient } from '@/lib/supabase/admin';

export interface AdminAccount { id: string; email: string; label: string | null; createdAt: string; lastSignInAt: string | null }

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 72; // limite de bcrypt

export async function listAdmins(): Promise<AdminAccount[]> {
  const db = serviceClient();
  const { data, error } = await db.from('admin_users').select('user_id,label,created_at').order('created_at');
  if (error) throw new Error(error.message);
  const out: AdminAccount[] = [];
  for (const row of data ?? []) {
    const { data: u } = await db.auth.admin.getUserById(row.user_id);
    out.push({
      id: row.user_id,
      email: u.user?.email ?? '(compte introuvable)',
      label: row.label,
      createdAt: row.created_at,
      lastSignInAt: u.user?.last_sign_in_at ?? null,
    });
  }
  return out;
}

export type CreateResult = { ok: true } | { ok: false; message: string };

export async function createAdmin(email: string, password: string, label: string | null): Promise<CreateResult> {
  const db = serviceClient();
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) {
    const exists = error?.code === 'email_exists' || /already been registered|already exists/i.test(error?.message ?? '');
    if (exists) return { ok: false, message: 'Un compte existe déjà avec cet e-mail.' };
    if (error?.code === 'weak_password') return { ok: false, message: 'Mot de passe trop faible : choisissez-en un plus long et moins courant.' };
    console.error('[admins/create]', error?.code, error?.message);
    return { ok: false, message: 'Création impossible. Réessayez.' };
  }
  const { error: e2 } = await db.from('admin_users').insert({ user_id: data.user.id, label });
  if (e2) {
    // Pas de compte à moitié créé : on retire l'utilisateur Auth.
    await db.auth.admin.deleteUser(data.user.id);
    console.error('[admins/create]', e2.message);
    return { ok: false, message: 'Création impossible. Réessayez.' };
  }
  return { ok: true };
}

/** Supprime le compte (Auth + admin_users). La session de cette personne cesse aussitôt d'être acceptée. */
export async function removeAdmin(id: string): Promise<boolean> {
  const { error } = await serviceClient().auth.admin.deleteUser(id);
  if (error) console.error('[admins/remove]', error.message);
  return !error;
}

export async function adminCount(): Promise<number> {
  const { count, error } = await serviceClient().from('admin_users').select('user_id', { count: 'exact', head: true });
  if (error) throw new Error(error.message);
  return count ?? 0;
}

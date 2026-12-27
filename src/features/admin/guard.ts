/** Contrôles communs des actions admin (POST de formulaires). */
import 'server-only';
import type { NextRequest } from 'next/server';
import { csrfValid } from '@/lib/http';
import { currentAdmin, type AdminUser } from '@/features/authentication/admin';

export async function readForm(req: NextRequest): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  try {
    const fd = await req.formData();
    for (const [k, v] of fd.entries()) if (typeof v === 'string') out[k] = v;
  } catch { /* corps invalide */ }
  return out;
}

/**
 * Vérifie le jeton CSRF puis la session admin (serveur). Retourne
 * l'admin ou un code d'erreur (419 session expirée, 401 non autorisé).
 */
export async function guardAdminPost(req: NextRequest, form: Record<string, string>): Promise<AdminUser | 419 | 401> {
  if (!csrfValid(req, form.csrf)) return 419;
  const admin = await currentAdmin();
  return admin ?? 401;
}

/** POST — ajoute un compte administrateur (réservé aux admins connectés). */
import type { NextRequest } from 'next/server';
import { seeOther } from '@/lib/http';
import { guardAdminPost, readForm } from '@/features/admin/guard';
import { redirectWithFlash, type Flash } from '@/features/admin/flash';
import { createAdmin, EMAIL_RE, PASSWORD_MAX, PASSWORD_MIN } from '@/features/admin/admins';

export const dynamic = 'force-dynamic';
const PAGE = '/admin/admins';

export async function POST(req: NextRequest) {
  const form = await readForm(req);
  const guard = await guardAdminPost(req, form);
  if (guard === 401) return seeOther('/admin/login');
  if (guard === 419) return redirectWithFlash(req, PAGE, [{ type: 'error', message: 'Session expirée. Veuillez recharger la page.' }]);

  const email = (form.email ?? '').trim().toLowerCase();
  const label = (form.label ?? '').trim().replace(/\s+/g, ' ');
  const password = form.password ?? '';
  // Le mot de passe n'est jamais renvoyé dans le formulaire.
  const values = { email, label };

  const errors: Flash[] = [];
  if (!EMAIL_RE.test(email) || email.length > 254) errors.push({ type: 'error', message: 'Adresse e-mail invalide.' });
  if ([...label].length > 60) errors.push({ type: 'error', message: 'Le nom ne doit pas dépasser 60 caractères.' });
  if (password.length < PASSWORD_MIN) errors.push({ type: 'error', message: `Le mot de passe doit contenir au moins ${PASSWORD_MIN} caractères.` });
  else if (password.length > PASSWORD_MAX) errors.push({ type: 'error', message: `Le mot de passe ne doit pas dépasser ${PASSWORD_MAX} caractères.` });
  else if (password !== (form.password_confirm ?? '')) errors.push({ type: 'error', message: 'Les deux mots de passe ne sont pas identiques.' });
  if (errors.length) return redirectWithFlash(req, PAGE, errors, values);

  const result = await createAdmin(email, password, label || null);
  if (!result.ok) return redirectWithFlash(req, PAGE, [{ type: 'error', message: result.message }], values);
  return redirectWithFlash(req, PAGE, [{ type: 'success', message: `Compte administrateur créé pour ${email}. Communiquez-lui son mot de passe de vive voix.` }]);
}

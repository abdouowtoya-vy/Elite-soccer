/** POST — supprime un compte administrateur (jamais le sien, jamais le dernier). */
import type { NextRequest } from 'next/server';
import { seeOther } from '@/lib/http';
import { guardAdminPost, readForm } from '@/features/admin/guard';
import { redirectWithFlash } from '@/features/admin/flash';
import { adminCount, listAdmins, removeAdmin } from '@/features/admin/admins';

export const dynamic = 'force-dynamic';
const PAGE = '/admin/admins';

export async function POST(req: NextRequest) {
  const form = await readForm(req);
  const guard = await guardAdminPost(req, form);
  if (guard === 401) return seeOther('/admin/login');
  if (guard === 419) return redirectWithFlash(req, PAGE, [{ type: 'error', message: 'Session expirée. Veuillez recharger la page.' }]);

  const id = form.id ?? '';
  const target = (await listAdmins()).find((a) => a.id === id);
  if (!target) return redirectWithFlash(req, PAGE, [{ type: 'error', message: 'Compte introuvable.' }]);
  if (target.id === guard.id) return redirectWithFlash(req, PAGE, [{ type: 'error', message: 'Vous ne pouvez pas supprimer votre propre compte.' }]);
  if ((await adminCount()) <= 1) return redirectWithFlash(req, PAGE, [{ type: 'error', message: 'Il doit rester au moins un administrateur.' }]);

  if (!(await removeAdmin(id))) return redirectWithFlash(req, PAGE, [{ type: 'error', message: 'Suppression impossible. Réessayez.' }]);
  return redirectWithFlash(req, PAGE, [{ type: 'success', message: `Compte ${target.email} supprimé : il ne peut plus se connecter.` }]);
}

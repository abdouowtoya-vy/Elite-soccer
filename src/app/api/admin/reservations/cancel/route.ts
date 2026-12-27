/** POST — annulation par l'admin ; le créneau redevient libre. */
import type { NextRequest } from 'next/server';
import { guardAdminPost, readForm } from '@/features/admin/guard';
import { redirectWithFlash } from '@/features/admin/flash';
import { cancelReservation, findReservation } from '@/features/booking/repo';

import { seeOther } from '@/lib/http';

export const dynamic = 'force-dynamic';

/** Retour uniquement vers une page admin interne (pas de redirection ouverte). */
function safeReturn(value: string | undefined): string {
  return value && /^\/admin(\/reservations|\/clients)?(\?[\w=&%.\-+]*)?$/.test(value) ? value : '/admin/reservations';
}

export async function POST(req: NextRequest) {
  const form = await readForm(req);
  const guard = await guardAdminPost(req, form);
  if (guard === 401) return seeOther('/admin/login');
  const back = safeReturn(form.return);
  if (guard === 419) return redirectWithFlash(req, back, [{ type: 'error', message: 'Session expirée. Veuillez recharger la page.' }]);

  const id = Math.trunc(Number(form.id) || 0);
  if (id > 0 && (await findReservation(id))) {
    await cancelReservation(id);
    return redirectWithFlash(req, back, [{ type: 'success', message: 'Réservation annulée. Le créneau est de nouveau disponible.' }]);
  }
  return redirectWithFlash(req, back, [{ type: 'error', message: 'Réservation introuvable.' }]);
}

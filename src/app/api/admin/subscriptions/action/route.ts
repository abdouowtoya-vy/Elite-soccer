/** POST — valider / refuser / arrêter un abonnement. */
import type { NextRequest } from 'next/server';
import { guardAdminPost, readForm } from '@/features/admin/guard';
import { redirectWithFlash, type Flash } from '@/features/admin/flash';
import { BookingValidationError } from '@/features/booking/rules';
import { cancelSubscription, findSubscription, rejectSubscription, validateSubscription } from '@/features/subscriptions/repo';

import { seeOther } from '@/lib/http';

export const dynamic = 'force-dynamic';
const STATUSES = ['pending', 'active', 'rejected', 'cancelled'];

export async function POST(req: NextRequest) {
  const form = await readForm(req);
  const guard = await guardAdminPost(req, form);
  if (guard === 401) return seeOther('/admin/login');
  const status = STATUSES.includes(form.status_filter ?? '') ? form.status_filter : '';
  const back = '/admin/subscriptions' + (status ? `?status=${status}` : '');
  if (guard === 419) return redirectWithFlash(req, back, [{ type: 'error', message: 'Session expirée. Veuillez recharger la page.' }]);

  const id = Math.trunc(Number(form.id) || 0);
  const sub = id ? await findSubscription(id) : null;
  let flash: Flash;
  if (!sub) {
    flash = { type: 'error', message: 'Abonnement introuvable.' };
  } else if (form.action === 'validate') {
    try {
      const conflicts = await validateSubscription(id);
      flash = conflicts.length
        ? { type: 'error', message: `Validation impossible, ces créneaux ne sont plus libres : ${conflicts.join(' ; ')}. Contactez le client pour changer ses créneaux, ou refusez la demande.` }
        : { type: 'success', message: `Abonnement validé : les réservations des 4 semaines sont créées pour ${sub.name}.` };
    } catch (e) {
      if (!(e instanceof BookingValidationError)) throw e;
      flash = { type: 'error', message: e.raw ?? e.message };
    }
  } else if (form.action === 'reject') {
    await rejectSubscription(id);
    flash = { type: 'success', message: 'Demande refusée.' };
  } else if (form.action === 'cancel') {
    const n = await cancelSubscription(id);
    flash = { type: 'success', message: `Abonnement arrêté : ${n} réservation(s) à venir annulée(s).` };
  } else {
    flash = { type: 'error', message: 'Action inconnue.' };
  }
  return redirectWithFlash(req, back, [flash]);
}

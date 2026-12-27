/** POST — ajout ou modification d'une réservation par l'admin. */
import type { NextRequest } from 'next/server';
import { t } from '@/i18n';
import { guardAdminPost, readForm } from '@/features/admin/guard';
import { redirectWithFlash } from '@/features/admin/flash';
import { BookingValidationError, SlotTakenError, slotExists, validateInput } from '@/features/booking/rules';
import { createReservation, findReservation, getOpeningHours, updateReservation } from '@/features/booking/repo';

import { seeOther } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const form = await readForm(req);
  const guard = await guardAdminPost(req, form);
  if (guard === 401) return seeOther('/admin/login');

  const id = Math.trunc(Number(form.id) || 0);
  const formPath = '/admin/reservations/edit' + (id ? `?id=${id}` : '');
  if (guard === 419) return redirectWithFlash(req, formPath, [{ type: 'error', message: 'Session expirée. Veuillez recharger la page.' }]);

  const existing = id ? await findReservation(id) : null;
  if (id && !existing) return redirectWithFlash(req, '/admin/reservations', [{ type: 'error', message: 'Réservation introuvable.' }]);

  const values = {
    name: (form.name ?? '').trim(), phone: (form.phone ?? '').trim(), date: (form.date ?? '').trim(),
    time: (form.time ?? '').trim(), notes: (form.notes ?? '').trim(),
    status: form.status === 'cancelled' ? 'cancelled' : 'confirmed',
  };
  const notes = [...values.notes].slice(0, 255).join('');

  try {
    const [name, phone, date, time] = validateInput(values.name, values.phone, values.date, values.time);
    // Un nouveau créneau doit exister dans les horaires d'ouverture.
    const slotChanged = !existing || date !== existing.reservation_date || time !== existing.start_time;
    if (slotChanged && !slotExists(date, time, await getOpeningHours())) {
      throw new BookingValidationError('', {}, 'Ce créneau ne fait pas partie des horaires d’ouverture de ce jour.');
    }
    if (existing) {
      await updateReservation(id, name, phone, date, time, values.status, notes);
      return redirectWithFlash(req, `/admin?date=${date}`, [{ type: 'success', message: 'Réservation modifiée.' }]);
    }
    await createReservation(name, phone, date, time, 'admin', notes);
    return redirectWithFlash(req, `/admin?date=${date}`, [{ type: 'success', message: 'Réservation ajoutée.' }]);
  } catch (e) {
    let message: string;
    if (e instanceof BookingValidationError) message = e.raw ?? t('fr', e.key, e.vars);
    else if (e instanceof SlotTakenError) message = t('fr', e.message);
    else {
      console.error('[admin/save]', (e as Error).message);
      message = 'Une erreur est survenue. Réessayez.';
    }
    return redirectWithFlash(req, formPath, [{ type: 'error', message }], values);
  }
}

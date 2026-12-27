/**
 * POST /api/book  { csrf, date, time, name, phone, website }
 * Crée une réservation, répond tout de suite, puis prévient le responsable.
 */
import { after, type NextRequest } from 'next/server';
import { site } from '@/config/site';
import { t } from '@/i18n';
import { csrfValid, json, langOf, readJson, str, validationMessage } from '@/lib/http';
import { formatDateLocal } from '@/lib/time';
import { assertSlotOpen, BookingValidationError, isDateInPublicWindow, SlotTakenError, validateInput } from '@/features/booking/rules';
import { createReservation, getOpeningHours } from '@/features/booking/repo';
import { buildReservationMessage, notifyEvent } from '@/services/notify';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const lang = langOf(req);
  const input = await readJson(req);
  if (!input) return json({ error: t(lang, 'err.request') }, 400);
  if (!csrfValid(req, input.csrf)) return json({ error: t(lang, 'err.session') }, 419);
  if (str(input.website) !== '') return json({ error: t(lang, 'err.refused') }, 400); // champ piège

  let created: { id: number; token: string };
  let name: string, phone: string, date: string, time: string;
  try {
    [name, phone, date, time] = validateInput(str(input.name), str(input.phone), str(input.date), str(input.time));
    if (!isDateInPublicWindow(date)) throw new BookingValidationError('err.date_closed');
    assertSlotOpen(date, time, await getOpeningHours());
    created = await createReservation(name, phone, date, time, 'online');
  } catch (e) {
    if (e instanceof BookingValidationError) return json({ error: validationMessage(lang, e) }, 422);
    if (e instanceof SlotTakenError) return json({ error: t(lang, 'err.slot_taken_public') }, 409);
    console.error('[book]', (e as Error).message);
    return json({ error: t(lang, 'err.server') }, 500);
  }

  // Notification après la réponse : un échec n'annule pas la réservation.
  after(() => notifyEvent('new_reservation', created.id, buildReservationMessage('new_reservation', { id: created.id, name, phone, date, time })));

  return json({
    ok: true,
    reservation: {
      id: created.id, name, date, dateLabel: formatDateLocal(date, lang), time,
      cancelToken: created.token, // gardée dans le navigateur, jamais affichée
      cancelHours: site.cancelHoursBefore,
    },
  }, 201);
}

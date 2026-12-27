/**
 * POST /api/cancel  { csrf, id, token }
 * Annulation par le client depuis l'appareil qui a réservé (clé secrète).
 */
import { after, type NextRequest } from 'next/server';
import { site } from '@/config/site';
import { t } from '@/i18n';
import { csrfValid, json, langOf, readJson, str } from '@/lib/http';
import { formatDateLocal } from '@/lib/time';
import { isCancellableByClient } from '@/features/booking/rules';
import { cancelByClientAtomic, findForClient, getOpeningHours } from '@/features/booking/repo';
import { buildReservationMessage, notifyEvent } from '@/services/notify';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const lang = langOf(req);
  const input = await readJson(req);
  if (!input) return json({ error: t(lang, 'err.request') }, 400);
  if (!csrfValid(req, input.csrf)) return json({ error: t(lang, 'err.session') }, 419);

  try {
    const id = Number(input.id);
    const token = str(input.token);
    const r = await findForClient(id, token);
    if (!r) return json({ error: t(lang, 'err.not_found') }, 422);
    if (r.status === 'cancelled') return json({ error: t(lang, 'err.already_cancelled') }, 422);
    if (!isCancellableByClient(r, await getOpeningHours())) {
      return json({ error: t(lang, 'err.cancel_late', { hours: site.cancelHoursBefore }) }, 422);
    }
    if (!(await cancelByClientAtomic(r.id, token))) return json({ error: t(lang, 'err.already_cancelled') }, 422);

    after(() => notifyEvent('cancellation', r.id, buildReservationMessage('cancellation', {
      id: r.id, name: r.name, phone: r.phone, date: r.reservation_date, time: r.start_time,
    })));
    return json({ ok: true, reservation: { id: r.id, date: r.reservation_date, dateLabel: formatDateLocal(r.reservation_date, lang), time: r.start_time } });
  } catch (e) {
    console.error('[cancel]', (e as Error).message);
    return json({ error: t(lang, 'err.server') }, 500);
  }
}

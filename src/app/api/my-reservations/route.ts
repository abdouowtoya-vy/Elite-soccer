/**
 * POST /api/my-reservations  { csrf, items: [{ id, token }, …] }
 * Réservations à venir du client, à partir des clés gardées dans son
 * navigateur. Un visiteur sans clé reçoit une liste vide.
 */
import type { NextRequest } from 'next/server';
import { site } from '@/config/site';
import { t } from '@/i18n';
import { csrfValid, json, langOf, readJson, str } from '@/lib/http';
import { formatDateLocal, nowInBusinessTz } from '@/lib/time';
import { isCancellableByClient, slotStartWall } from '@/features/booking/rules';
import { findForClient, getOpeningHours } from '@/features/booking/repo';

export const dynamic = 'force-dynamic';
const MAX_ITEMS = 20;

export async function POST(req: NextRequest) {
  const lang = langOf(req);
  const input = await readJson(req);
  if (!input || !csrfValid(req, input.csrf)) return json({ error: t(lang, 'err.request') }, 400);

  const items = Array.isArray(input.items) ? input.items.slice(0, MAX_ITEMS) : [];
  try {
    const hours = await getOpeningHours();
    const nowWall = nowInBusinessTz().wall;
    const found = await Promise.all(items.map((item) => {
      const it = (item ?? {}) as Record<string, unknown>;
      return findForClient(Number(it.id), str(it.token));
    }));
    const result = found
      .filter((r) => r !== null && r.status === 'confirmed')
      .filter((r) => slotStartWall(r!.reservation_date, r!.start_time, hours) > nowWall) // à venir
      .map((r) => ({
        id: r!.id, name: r!.name, date: r!.reservation_date, dateLabel: formatDateLocal(r!.reservation_date, lang),
        time: r!.start_time, cancellable: isCancellableByClient(r!, hours),
      }))
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    return json({ reservations: result, cancelHours: site.cancelHoursBefore });
  } catch (e) {
    console.error('[my_reservations]', (e as Error).message);
    return json({ error: t(lang, 'err.unavailable') }, 500);
  }
}

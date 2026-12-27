/** GET /api/slots?date=AAAA-MM-JJ — créneaux d'une date (aucune donnée personnelle). */
import type { NextRequest } from 'next/server';
import { site } from '@/config/site';
import { t } from '@/i18n';
import { json, langOf } from '@/lib/http';
import { formatDateLocal, parseDate } from '@/lib/time';
import { isDateInPublicWindow } from '@/features/booking/rules';
import { slotsForDate } from '@/features/booking/repo';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const lang = langOf(req);
  const date = parseDate(req.nextUrl.searchParams.get('date'));
  if (date === null) return json({ error: t(lang, 'err.date') }, 422);
  if (!isDateInPublicWindow(date)) return json({ error: t(lang, 'err.date_window', { days: site.daysAhead }) }, 422);
  try {
    return json({ date, dateLabel: formatDateLocal(date, lang), slots: await slotsForDate(date) });
  } catch (e) {
    console.error('[slots]', (e as Error).message);
    return json({ error: t(lang, 'err.unavailable') }, 500);
  }
}

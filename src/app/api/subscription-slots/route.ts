/** GET /api/subscription-slots?start=AAAA-MM-JJ — grille hebdomadaire libre / prise. */
import type { NextRequest } from 'next/server';
import { t } from '@/i18n';
import { json, langOf } from '@/lib/http';
import { formatDateLocal, parseDate } from '@/lib/time';
import { isStartInWindow } from '@/features/subscriptions/rules';
import { grid } from '@/features/subscriptions/repo';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const lang = langOf(req);
  const start = parseDate(req.nextUrl.searchParams.get('start'));
  if (start === null || !isStartInWindow(start)) return json({ error: t(lang, 'err.sub_start') }, 422);
  try {
    const g = await grid(start, lang);
    return json({ ...g, startLabel: formatDateLocal(g.start, lang), endLabel: formatDateLocal(g.end, lang) });
  } catch (e) {
    console.error('[subscription_slots]', (e as Error).message);
    return json({ error: t(lang, 'err.unavailable') }, 500);
  }
}

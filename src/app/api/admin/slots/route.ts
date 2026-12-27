/** GET /api/admin/slots?date= — créneaux détaillés (admin uniquement). */
import type { NextRequest } from 'next/server';
import { json } from '@/lib/http';
import { parseDate } from '@/lib/time';
import { currentAdmin } from '@/features/authentication/admin';
import { slotsForDate } from '@/features/booking/repo';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!(await currentAdmin())) return json({ error: 'Non autorisé.' }, 401);
  const date = parseDate(req.nextUrl.searchParams.get('date'));
  if (date === null) return json({ error: 'Date invalide.' }, 422);
  return json({ slots: await slotsForDate(date, true) });
}

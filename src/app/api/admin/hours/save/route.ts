/** POST — enregistre les horaires d'ouverture (heures pleines). */
import type { NextRequest } from 'next/server';
import { serviceClient } from '@/lib/supabase/admin';
import { WEEKDAY_NAMES_FR } from '@/lib/time';
import { TIME_RE } from '@/features/booking/rules';
import { guardAdminPost, readForm } from '@/features/admin/guard';
import { redirectWithFlash, type Flash } from '@/features/admin/flash';

import { seeOther } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const form = await readForm(req);
  const guard = await guardAdminPost(req, form);
  if (guard === 401) return seeOther('/admin/login');
  if (guard === 419) return redirectWithFlash(req, '/admin/hours', [{ type: 'error', message: 'Session expirée. Veuillez recharger la page.' }]);

  const errors: Flash[] = [];
  const rows = [];
  const values: Record<string, string> = {};
  for (let d = 0; d <= 6; d++) {
    const isOpen = !!form[`is_open_${d}`];
    const open = form[`open_${d}`] ?? '';
    const close = form[`close_${d}`] ?? '';
    values[`is_open_${d}`] = isOpen ? '1' : '';
    values[`open_${d}`] = open;
    values[`close_${d}`] = close;
    // Les créneaux étant d'une heure pile, on impose des heures pleines.
    if (!TIME_RE.test(open) || !TIME_RE.test(close)) {
      errors.push({ type: 'error', message: `${WEEKDAY_NAMES_FR[d]} : utilisez des heures pleines (ex. 16:00).` });
    } else if (isOpen && open === close) {
      errors.push({ type: 'error', message: `${WEEKDAY_NAMES_FR[d]} : l’heure de fermeture doit différer de l’ouverture.` });
    }
    rows.push({ weekday: d, is_open: isOpen, open_time: `${open}:00`, close_time: `${close}:00` });
  }
  if (errors.length) return redirectWithFlash(req, '/admin/hours', errors, values);

  const { error } = await serviceClient().from('opening_hours').upsert(rows, { onConflict: 'weekday' });
  if (error) {
    console.error('[admin/hours]', error.message);
    return redirectWithFlash(req, '/admin/hours', [{ type: 'error', message: 'Enregistrement impossible. Réessayez.' }], values);
  }
  return redirectWithFlash(req, '/admin/hours', [{ type: 'success', message: 'Horaires enregistrés. Les réservations existantes ne sont pas modifiées.' }]);
}

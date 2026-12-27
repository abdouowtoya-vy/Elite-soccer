/** POST /api/admin/logout — déconnexion (protégée par CSRF). */
import type { NextRequest } from 'next/server';
import { authClient } from '@/lib/supabase/server';
import { csrfValid, seeOther } from '@/lib/http';
import { readForm } from '@/features/admin/guard';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const form = await readForm(req);
  if (csrfValid(req, form.csrf)) await (await authClient()).auth.signOut({ scope: 'local' });
  const res = seeOther('/admin/login');
  res.cookies.delete('es_seen');
  return res;
}

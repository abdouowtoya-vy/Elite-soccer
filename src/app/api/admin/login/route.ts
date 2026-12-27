/** POST /api/admin/login — connexion (5 échecs max par 15 min et par IP). */
import type { NextRequest } from 'next/server';
import { authClient } from '@/lib/supabase/server';
import { serviceClient } from '@/lib/supabase/admin';
import { clientIp, csrfValid, seeOther } from '@/lib/http';
import { readForm } from '@/features/admin/guard';
import { redirectWithFlash } from '@/features/admin/flash';
import { attemptsCount, clearAttempts, recordAttempt } from '@/features/booking/repo';

export const dynamic = 'force-dynamic';
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MINUTES = 15;

export async function POST(req: NextRequest) {
  const form = await readForm(req);
  const username = (form.username ?? '').trim();
  const password = form.password ?? '';
  const ip = clientIp(req);
  const back = (message: string) => redirectWithFlash(req, '/admin/login', [{ type: 'error', message }], { username });

  if (!csrfValid(req, form.csrf)) return back('Session expirée, veuillez réessayer.');
  if ((await attemptsCount('login', ip, LOGIN_WINDOW_MINUTES)) >= LOGIN_MAX_ATTEMPTS) {
    return back(`Trop de tentatives. Réessayez dans ${LOGIN_WINDOW_MINUTES} minutes.`);
  }
  if (username === '' || password === '') return back('Identifiant ou mot de passe incorrect.');

  const supabase = await authClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: username, password });
  const isAdmin = !error && data.user
    ? !!(await serviceClient().from('admin_users').select('user_id').eq('user_id', data.user.id).maybeSingle()).data
    : false;
  if (!isAdmin) {
    if (!error) await supabase.auth.signOut({ scope: 'local' }); // compte valide mais pas administrateur
    await recordAttempt('login', ip);
    return back('Identifiant ou mot de passe incorrect.');
  }

  await clearAttempts('login', ip);
  const res = seeOther('/admin');
  res.cookies.set('es_seen', String(Math.floor(Date.now() / 1000)), {
    httpOnly: true, sameSite: 'lax', secure: req.nextUrl.protocol === 'https:', path: '/', maxAge: 7200,
  });
  return res;
}

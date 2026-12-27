/**
 * POST /api/admin/push   { csrf, action: 'subscribe' | 'unsubscribe', subscription }
 * Enregistre (ou retire) l'abonnement Web Push du téléphone de l'admin.
 */
import type { NextRequest } from 'next/server';
import { csrfValid, json, readJson, str } from '@/lib/http';
import { serviceClient } from '@/lib/supabase/admin';
import { currentAdmin } from '@/features/authentication/admin';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const input = await readJson(req);
  if (!input || !csrfValid(req, input.csrf)) return json({ error: 'Session expirée.' }, 419);
  const admin = await currentAdmin();
  if (!admin) return json({ error: 'Non autorisé.' }, 401);

  const sub = (input.subscription ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  const endpoint = str(sub.endpoint);
  if (!/^https:\/\/[^\s]{10,2000}$/.test(endpoint)) return json({ error: 'Abonnement invalide.' }, 422);
  const db = serviceClient();

  if (input.action === 'unsubscribe') {
    await db.from('push_subscriptions').delete().eq('endpoint', endpoint);
    return json({ ok: true });
  }
  const p256dh = str(sub.keys?.p256dh);
  const auth = str(sub.keys?.auth);
  if (!/^[\w-]{80,100}$/.test(p256dh) || !/^[\w-]{16,30}$/.test(auth)) return json({ error: 'Abonnement invalide.' }, 422);
  const { error } = await db.from('push_subscriptions').upsert({
    user_id: admin.id, endpoint, p256dh, auth, user_agent: (req.headers.get('user-agent') ?? '').slice(0, 255), failures: 0,
  }, { onConflict: 'endpoint' });
  if (error) {
    console.error('[push/subscribe]', error.message);
    return json({ error: 'Enregistrement impossible.' }, 500);
  }
  return json({ ok: true });
}

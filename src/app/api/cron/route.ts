/**
 * Tâche planifiée (Cron Trigger Cloudflare gratuit, toutes les 30 min) :
 *  - garde le projet Supabase Free actif (pause après 7 jours sans activité) ;
 *  - relance les notifications échouées (3 tentatives max, < 24 h).
 * Protégée par CRON_SECRET (appel interne du Worker uniquement).
 */
import type { NextRequest } from 'next/server';
import { json } from '@/lib/http';
import { safeEqual } from '@/lib/crypto';
import { env } from '@/lib/env';
import { serviceClient } from '@/lib/supabase/admin';
import { retryFailedNotifications } from '@/services/notify';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const secret = env.cronSecret();
  const given = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
  if (!secret || !safeEqual(given, secret)) return json({ error: 'Non autorisé.' }, 401);

  const { error } = await serviceClient().from('opening_hours').select('weekday').limit(1);
  if (error) return json({ ok: false, error: 'database' }, 500);
  const retried = await retryFailedNotifications();
  return json({ ok: true, retried });
}

/**
 * POST /api/subscribe  { csrf, name, phone, start, hours, slots, website }
 * Demande d'abonnement « en attente » ; rien n'est réservé avant validation.
 */
import { after, type NextRequest } from 'next/server';
import { t } from '@/i18n';
import { clientIp, csrfValid, json, langOf, readJson, str, validationMessage } from '@/lib/http';
import { formatDateLocal, formatPrice } from '@/lib/time';
import { BookingValidationError } from '@/features/booking/rules';
import { attemptsCount, recordAttempt } from '@/features/booking/repo';
import { slotsLabel } from '@/features/subscriptions/rules';
import { requestSubscription } from '@/features/subscriptions/repo';
import { buildSubscriptionMessage, notifyEvent } from '@/services/notify';

export const dynamic = 'force-dynamic';
const SUBSCRIBE_MAX_PER_HOUR = 5;

export async function POST(req: NextRequest) {
  const lang = langOf(req);
  const input = await readJson(req);
  if (!input) return json({ error: t(lang, 'err.request') }, 400);
  if (!csrfValid(req, input.csrf)) return json({ error: t(lang, 'err.session') }, 419);
  if (str(input.website) !== '') return json({ error: t(lang, 'err.refused') }, 400);

  const ip = clientIp(req);
  try {
    if ((await attemptsCount('subscr', ip, 60)) >= SUBSCRIBE_MAX_PER_HOUR) return json({ error: t(lang, 'err.sub_too_many') }, 429);
    const sub = await requestSubscription(str(input.name), str(input.phone), str(input.start), Number(input.hours ?? 0), input.slots);
    await recordAttempt('subscr', ip); // compte les demandes pour la limite ci-dessus

    after(() => notifyEvent('subscription_request', sub.id, buildSubscriptionMessage(sub)));
    return json({
      ok: true,
      subscription: {
        id: sub.id, name: sub.name, hours: sub.hours_per_week, price: formatPrice(sub.price),
        startLabel: formatDateLocal(sub.start_date, lang), slotsLabel: slotsLabel(lang, sub.slots),
      },
    }, 201);
  } catch (e) {
    if (e instanceof BookingValidationError) return json({ error: validationMessage(lang, e) }, 422);
    console.error('[subscribe]', (e as Error).message);
    return json({ error: t(lang, 'err.server') }, 500);
  }
}

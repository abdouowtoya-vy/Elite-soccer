/**
 * Notifications au responsable : nouvelle réservation, annulation par le
 * client, demande d'abonnement.
 *
 * - Canal gratuit : Web Push vers les téléphones où l'admin a activé les
 *   notifications. Canal optionnel : WhatsApp Cloud (désactivé par défaut).
 * - Une seule notification par évènement (contrainte unique kind + ref_id).
 * - Un échec n'annule jamais la réservation ; nouvelles tentatives limitées
 *   à 3 (tâche planifiée quotidienne + à chaque nouvel évènement).
 */
import 'server-only';
import { serviceClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { formatPhone } from '@/lib/phone';
import { formatDateFr, formatPrice, WEEKDAY_NAMES_FR } from '@/lib/time';
import { sendPush } from '@/services/push/webpush';
import { sendWhatsApp, type WaStatus } from '@/services/whatsapp/whatsapp';
import { setReservationWhatsAppStatus } from '@/features/booking/repo';
import { setSubscriptionWhatsAppStatus } from '@/features/subscriptions/repo';

export const MAX_ATTEMPTS = 3;

type Kind = 'new_reservation' | 'cancellation' | 'subscription_request';

interface Message {
  title: string;
  body: string;
  url: string;
  waText: string;
  waTemplate: string;
  waParams: string[];
}

export function buildReservationMessage(kind: 'new_reservation' | 'cancellation', p: { id: number; name: string; phone: string; date: string; time: string }): Message {
  const cfg = env.whatsapp();
  const title = kind === 'new_reservation' ? 'Nouvelle réservation ELITE SOCCER' : 'Réservation ANNULÉE par le client';
  const dateLabel = formatDateFr(p.date);
  const phoneLabel = formatPhone(p.phone);
  return {
    title,
    body: `${p.name} · ${phoneLabel}\n${dateLabel} à ${p.time}`,
    url: `/admin?date=${p.date}`,
    waText: `*${title}*\nClient : ${p.name}\nTéléphone : ${phoneLabel}\nDate : ${dateLabel}\nHeure : ${p.time}`,
    waTemplate: kind === 'new_reservation' ? cfg.templateName : cfg.cancelTemplateName,
    waParams: [p.name, phoneLabel, dateLabel, p.time],
  };
}

export function buildSubscriptionMessage(s: { id: number; name: string; phone: string; hours_per_week: number; price: number; start_date: string; slots: { weekday: number; time: string }[] }): Message {
  const phoneLabel = formatPhone(s.phone);
  const formula = `${s.hours_per_week} h/semaine – ${formatPrice(s.price)} MRU/mois`;
  const startLabel = formatDateFr(s.start_date);
  const slotsLabel = s.slots.map((x) => `${WEEKDAY_NAMES_FR[x.weekday]} ${x.time}`).join(', ');
  return {
    title: "Nouvelle demande d'ABONNEMENT",
    body: `${s.name} · ${phoneLabel}\n${formula}\nDébut : ${startLabel}\n${slotsLabel}`,
    url: '/admin/subscriptions?status=pending',
    waText: `*Nouvelle demande d'ABONNEMENT ELITE SOCCER*\nClient : ${s.name}\nTéléphone : ${phoneLabel}\n`
      + `Formule : ${formula}\nDébut : ${startLabel} (4 semaines)\nCréneaux : ${slotsLabel}\n`
      + 'À valider dans l’espace admin après paiement.',
    waTemplate: env.whatsapp().subscriptionTemplateName,
    waParams: [s.name, phoneLabel, formula, startLabel, slotsLabel],
  };
}

/** Envoie à tous les appareils abonnés ; retourne le nombre d'envois réussis. */
async function deliverPush(msg: Message, tag: string): Promise<{ ok: number; targets: number }> {
  const publicKey = env.vapidPublicKey();
  const privateKey = env.vapidPrivateKey();
  if (!publicKey || !privateKey) return { ok: 0, targets: 0 };

  const db = serviceClient();
  const { data: subs, error } = await db.from('push_subscriptions').select('id,endpoint,p256dh,auth,failures');
  if (error) throw new Error(`[push_subscriptions] ${error.message}`);

  let ok = 0;
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      const status = await sendPush(s, { title: msg.title, body: msg.body, url: msg.url, tag },
        { publicKey, privateKey, subject: env.vapidSubject() });
      if (status >= 200 && status < 300) {
        ok++;
        await db.from('push_subscriptions').update({ last_success_at: new Date().toISOString(), failures: 0 }).eq('id', s.id);
      } else if (status === 404 || status === 410) {
        await db.from('push_subscriptions').delete().eq('id', s.id); // appareil désabonné
      } else {
        await db.from('push_subscriptions').update({ failures: s.failures + 1 }).eq('id', s.id);
        console.error(`[push] HTTP ${status}`);
      }
    } catch (e) {
      console.error('[push] erreur', (e as Error).message);
    }
  }));
  return { ok, targets: subs?.length ?? 0 };
}

async function deliver(id: number, kind: Kind, refId: number, msg: Message, attempts: number): Promise<void> {
  const db = serviceClient();
  let status: 'sent' | 'failed' | 'skipped' = 'failed';
  let lastError: string | null = null;
  let wa: WaStatus = 'disabled';
  try {
    const [push, waStatus] = await Promise.all([deliverPush(msg, `${kind}-${refId}`), sendWhatsApp(msg.waText, msg.waTemplate, msg.waParams)]);
    wa = waStatus;
    if (push.ok > 0 || wa === 'sent') status = 'sent';
    else if (push.targets === 0 && wa === 'disabled') { status = 'skipped'; lastError = 'Aucun appareil abonné aux notifications.'; }
    else lastError = `push ${push.ok}/${push.targets}, whatsapp ${wa}`;
  } catch (e) {
    lastError = (e as Error).message.slice(0, 300);
  }
  await db.from('notifications').update({
    status, attempts: attempts + 1, last_error: lastError, sent_at: status === 'sent' ? new Date().toISOString() : null,
  }).eq('id', id);

  // Statut WhatsApp affiché dans l'admin (comme la version PHP).
  if (kind === 'new_reservation') await setReservationWhatsAppStatus(refId, wa);
  if (kind === 'subscription_request') await setSubscriptionWhatsAppStatus(refId, wa);
}

/**
 * Enregistre puis envoie la notification d'un évènement (une seule fois).
 * À appeler APRÈS la réponse au client (after()).
 */
export async function notifyEvent(kind: Kind, refId: number, msg: Message): Promise<void> {
  try {
    const { data, error } = await serviceClient().from('notifications')
      .upsert({ kind, ref_id: refId, payload: msg }, { onConflict: 'kind,ref_id', ignoreDuplicates: true })
      .select('id');
    if (error) throw new Error(error.message);
    if (!data?.length) return; // déjà notifié : pas de doublon
    await deliver(Number(data[0].id), kind, refId, msg, 0);
  } catch (e) {
    console.error(`[notify/${kind}]`, (e as Error).message);
  }
}

/** Nouvelles tentatives des notifications échouées (bornées), < 24 h. */
export async function retryFailedNotifications(): Promise<number> {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { data, error } = await serviceClient().from('notifications')
    .select('id,kind,ref_id,payload,attempts').eq('status', 'failed').lt('attempts', MAX_ATTEMPTS).gte('created_at', since).limit(20);
  if (error) throw new Error(error.message);
  for (const n of data ?? []) await deliver(Number(n.id), n.kind as Kind, Number(n.ref_id), n.payload as Message, n.attempts);
  return data?.length ?? 0;
}

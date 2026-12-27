/**
 * Accès aux données des abonnements (Supabase, côté serveur uniquement).
 */
import 'server-only';
import { serviceClient } from '@/lib/supabase/admin';
import { normalizePhone } from '@/lib/phone';
import { addDays, parseDate } from '@/lib/time';
import { BookingValidationError, cleanName } from '@/features/booking/rules';
import { bookedByDate, getOpeningHours } from '@/features/booking/repo';
import type { Lang } from '@/i18n';
import {
  WEEKS, cleanSlots, isStartInWindow, maxHours, minHours, planValidation, priceFor, sortSlots, weeklyGrid,
  type WeeklySlot,
} from './rules';

export interface SubscriptionRow {
  id: number;
  customer_id: number;
  hours_per_week: number;
  price: number;
  start_date: string;
  weeks: number;
  status: 'pending' | 'active' | 'rejected' | 'cancelled';
  whatsapp_status: string;
  created_at: string;
  validated_at: string | null;
  name: string;
  phone: string;
  upcoming: number;
  slots: WeeklySlot[];
}

function fail(error: { message: string; code?: string } | null, context: string): void {
  if (error) throw new Error(`[${context}] ${error.code ?? ''} ${error.message}`);
}

export async function grid(start: string, lang: Lang) {
  const [hours, booked] = await Promise.all([getOpeningHours(), bookedByDate(start, addDays(start, WEEKS * 7 + 6))]);
  return weeklyGrid(start, hours, booked, lang);
}

/** Enregistre une demande « en attente ». Lève BookingValidationError. */
export async function requestSubscription(rawName: string, rawPhone: string, rawStart: string, hours: number, slots: unknown): Promise<SubscriptionRow> {
  const name = cleanName(rawName);
  const phone = normalizePhone(rawPhone);
  if (phone === null) throw new BookingValidationError('err.phone');
  const start = parseDate(rawStart);
  if (start === null || !isStartInWindow(start)) throw new BookingValidationError('err.sub_start');

  const openingHours = await getOpeningHours();
  if (!Number.isInteger(hours) || hours < minHours() || hours > maxHours(openingHours)) throw new BookingValidationError('err.sub_hours');

  const clean = cleanSlots(slots, hours);
  const booked = await bookedByDate(start, addDays(start, WEEKS * 7 + 6));
  const cells = weeklyGrid(start, openingHours, booked, 'fr').cells;
  for (const s of clean) {
    if (cells[`${s.weekday}-${s.time}`] !== 'free') throw new BookingValidationError('err.sub_taken');
  }

  const { data, error } = await serviceClient().rpc('es_request_subscription', {
    p_name: name, p_phone: phone, p_hours: hours, p_price: priceFor(hours), p_start: start, p_weeks: WEEKS, p_slots: clean,
  });
  fail(error, 'request_subscription');
  const sub = await findSubscription(Number(data));
  if (!sub) throw new Error('subscription vanished');
  return sub;
}

export async function listSubscriptions(status: string): Promise<SubscriptionRow[]> {
  const { data, error } = await serviceClient().rpc('es_admin_subscriptions', { p_status: status });
  fail(error, 'list_subscriptions');
  return ((data ?? []) as SubscriptionRow[]).map((s) => ({ ...s, id: Number(s.id), customer_id: Number(s.customer_id) }));
}

export async function findSubscription(id: number): Promise<SubscriptionRow | null> {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const { data, error } = await serviceClient()
    .from('subscriptions')
    .select('*,customers(name,phone),subscription_slots(weekday,start_time)')
    .eq('id', id).maybeSingle();
  fail(error, 'find_subscription');
  if (!data) return null;
  const c = data.customers as { name: string; phone: string };
  const slots = sortSlots((data.subscription_slots as { weekday: number; start_time: string }[])
    .map((s) => ({ weekday: Number(s.weekday), time: s.start_time.slice(0, 5) })));
  return { ...(data as SubscriptionRow), id: Number(data.id), customer_id: Number(data.customer_id), name: c.name, phone: c.phone, upcoming: 0, slots };
}

/**
 * Valide une demande : toutes les réservations des 4 semaines en une
 * transaction. Retourne la liste des conflits (vide si validé).
 */
export async function validateSubscription(id: number): Promise<string[]> {
  const sub = await findSubscription(id);
  if (!sub || sub.status !== 'pending') throw new BookingValidationError('', {}, 'Cette demande ne peut plus être validée.');

  const [hours, booked] = await Promise.all([getOpeningHours(), bookedByDate(sub.start_date, addDays(sub.start_date, WEEKS * 7 + 6))]);
  const { rows, conflicts } = planValidation(sub.start_date, sub.slots, hours, booked);
  if (conflicts.length) return conflicts;

  const { error } = await serviceClient().rpc('es_validate_subscription', { p_id: id, p_rows: rows });
  if (error?.code === '23505') return ['Un créneau vient d’être réservé par quelqu’un d’autre. Réessayez pour voir lequel.'];
  if (error?.code === 'P0001') throw new BookingValidationError('', {}, 'Cette demande ne peut plus être validée.');
  fail(error, 'validate_subscription');
  return [];
}

export async function rejectSubscription(id: number): Promise<void> {
  const { error } = await serviceClient().rpc('es_reject_subscription', { p_id: id });
  fail(error, 'reject_subscription');
}

/** Arrête un abonnement actif ; retourne le nombre de réservations annulées. */
export async function cancelSubscription(id: number): Promise<number> {
  const { data, error } = await serviceClient().rpc('es_cancel_subscription', { p_id: id });
  fail(error, 'cancel_subscription');
  return Number(data ?? 0);
}

export async function setSubscriptionWhatsAppStatus(id: number, status: string): Promise<void> {
  const { error } = await serviceClient().from('subscriptions').update({ whatsapp_status: status }).eq('id', id);
  fail(error, 'sub_wa_status');
}

export async function subscriptionCounts(): Promise<Record<string, number>> {
  const counts: Record<string, number> = { pending: 0, active: 0, rejected: 0, cancelled: 0 };
  await Promise.all(Object.keys(counts).map(async (status) => {
    const { count, error } = await serviceClient().from('subscriptions').select('id', { count: 'exact', head: true }).eq('status', status);
    fail(error, 'sub_counts');
    counts[status] = count ?? 0;
  }));
  return counts;
}

export async function pendingCount(): Promise<number> {
  const { count, error } = await serviceClient().from('subscriptions').select('id', { count: 'exact', head: true }).eq('status', 'pending');
  fail(error, 'pending_count');
  return count ?? 0;
}

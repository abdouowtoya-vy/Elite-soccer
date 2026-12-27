/**
 * Accès aux données des réservations (Supabase, côté serveur uniquement).
 */
import 'server-only';
import { serviceClient } from '@/lib/supabase/admin';
import { randomHex, sha256Hex } from '@/lib/crypto';
import { hm } from '@/lib/time';
import {
  indexHours, slotsForDate as computeSlots, SlotTakenError, BookingValidationError,
  type BookedRow, type HoursByWeekday, type OpeningHour, type Slot,
} from './rules';

export interface ReservationRow {
  id: number;
  customer_id: number;
  subscription_id: number | null;
  reservation_date: string;
  start_time: string;
  status: 'confirmed' | 'cancelled';
  source: 'online' | 'admin' | 'subscription';
  notes: string | null;
  whatsapp_status: string;
  cancel_token_hash: string | null;
  cancelled_by: 'admin' | 'client' | null;
  created_at: string;
  name: string;
  phone: string;
}

function fail(error: { message: string; code?: string } | null, context: string): void {
  if (error) throw new Error(`[${context}] ${error.code ?? ''} ${error.message}`);
}

export async function getOpeningHoursRows(): Promise<OpeningHour[]> {
  const { data, error } = await serviceClient()
    .from('opening_hours').select('weekday,is_open,open_time,close_time').order('weekday');
  fail(error, 'opening_hours');
  return (data ?? []) as OpeningHour[];
}

export async function getOpeningHours(): Promise<HoursByWeekday> {
  return indexHours(await getOpeningHoursRows());
}

/** Réservations confirmées entre deux dates, regroupées par date. */
export async function bookedByDate(from: string, to: string): Promise<Map<string, BookedRow[]>> {
  const { data, error } = await serviceClient()
    .from('reservations')
    .select('id,reservation_date,start_time,customers(name,phone)')
    .eq('status', 'confirmed').gte('reservation_date', from).lte('reservation_date', to);
  fail(error, 'booked');
  const map = new Map<string, BookedRow[]>();
  for (const r of (data ?? []) as unknown as { id: number; reservation_date: string; start_time: string; customers: { name: string; phone: string } }[]) {
    const list = map.get(r.reservation_date) ?? [];
    list.push({ id: Number(r.id), start_time: r.start_time, name: r.customers.name, phone: r.customers.phone });
    map.set(r.reservation_date, list);
  }
  return map;
}

export async function slotsForDate(ymd: string, withDetails = false, hours?: HoursByWeekday): Promise<Slot[]> {
  const [h, booked] = await Promise.all([hours ?? getOpeningHours(), bookedByDate(ymd, ymd)]);
  return computeSlots(ymd, h, booked.get(ymd) ?? [], withDetails);
}

/**
 * Crée une réservation confirmée. L'index unique de la base garantit
 * qu'un créneau ne peut être réservé qu'une fois, même en simultané.
 * Retourne l'id et la clé secrète d'annulation (seule son empreinte est stockée).
 */
export async function createReservation(
  name: string, phone: string, ymd: string, time: string, source: 'online' | 'admin', notes: string | null = null,
): Promise<{ id: number; token: string }> {
  const token = randomHex(32);
  const { data, error } = await serviceClient().rpc('es_create_reservation', {
    p_name: name, p_phone: phone, p_date: ymd, p_time: time,
    p_source: source, p_notes: notes ?? '', p_token_hash: await sha256Hex(token),
    p_whatsapp_status: source === 'online' ? 'pending' : 'none',
  });
  if (error?.code === '23505') throw new SlotTakenError('err.slot_taken');
  fail(error, 'create_reservation');
  return { id: Number(data), token };
}

export async function updateReservation(
  id: number, name: string, phone: string, ymd: string, time: string, status: string, notes: string | null,
): Promise<void> {
  const { error } = await serviceClient().rpc('es_update_reservation', {
    p_id: id, p_name: name, p_phone: phone, p_date: ymd, p_time: time, p_status: status, p_notes: notes ?? '',
  });
  if (error?.code === '23505') throw new SlotTakenError('err.slot_occupied');
  if (error?.code === 'P0002') throw new BookingValidationError('err.not_found');
  fail(error, 'update_reservation');
}

/** Annulation par l'admin : le créneau redevient libre. */
export async function cancelReservation(id: number): Promise<void> {
  const { error } = await serviceClient().from('reservations')
    .update({ status: 'cancelled', cancelled_by: 'admin' }).eq('id', id);
  fail(error, 'cancel_reservation');
}

const RESERVATION_SELECT = 'id,customer_id,subscription_id,reservation_date,start_time,status,source,notes,whatsapp_status,cancel_token_hash,cancelled_by,created_at,customers(name,phone)';

function flatten(r: Record<string, unknown>): ReservationRow {
  const c = r.customers as { name: string; phone: string };
  return { ...(r as unknown as ReservationRow), id: Number(r.id), name: c.name, phone: c.phone, start_time: hm(String(r.start_time)) };
}

export async function findReservation(id: number): Promise<ReservationRow | null> {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const { data, error } = await serviceClient().from('reservations').select(RESERVATION_SELECT).eq('id', id).maybeSingle();
  fail(error, 'find_reservation');
  return data ? flatten(data) : null;
}

/** Réservation du client (id + clé secrète gardée dans son navigateur), sinon null. */
export async function findForClient(id: number, token: string): Promise<ReservationRow | null> {
  if (!Number.isSafeInteger(id) || id <= 0 || !/^[a-f0-9]{64}$/.test(token)) return null;
  const { data, error } = await serviceClient().from('reservations').select(RESERVATION_SELECT)
    .eq('id', id).eq('cancel_token_hash', await sha256Hex(token)).maybeSingle();
  fail(error, 'find_for_client');
  return data ? flatten(data) : null;
}

/** Annule si la clé correspond et si la réservation est encore confirmée. */
export async function cancelByClientAtomic(id: number, token: string): Promise<boolean> {
  const { data, error } = await serviceClient().rpc('es_cancel_by_client', { p_id: id, p_token_hash: await sha256Hex(token) });
  fail(error, 'cancel_by_client');
  return Array.isArray(data) && data.length > 0;
}

export async function setReservationWhatsAppStatus(id: number, status: string): Promise<void> {
  const { error } = await serviceClient().from('reservations').update({ whatsapp_status: status }).eq('id', id);
  fail(error, 'wa_status');
}

/* --------------------------- Limitation des essais --------------------------- */

export async function attemptsCount(kind: string, ip: string, windowMinutes: number): Promise<number> {
  const { data, error } = await serviceClient().rpc('es_attempts_count', { p_kind: kind, p_ip: ip, p_window_minutes: windowMinutes });
  fail(error, 'attempts_count');
  return Number(data ?? 0);
}

export async function recordAttempt(kind: string, ip: string): Promise<void> {
  const { error } = await serviceClient().from('login_attempts').insert({ kind, ip: ip.slice(0, 45) });
  fail(error, 'record_attempt');
}

export async function clearAttempts(kind: string, ip: string): Promise<void> {
  const { error } = await serviceClient().from('login_attempts').delete().eq('kind', kind).eq('ip', ip);
  fail(error, 'clear_attempts');
}

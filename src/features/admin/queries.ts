/** Lectures de l'espace admin. */
import 'server-only';
import { serviceClient } from '@/lib/supabase/admin';

function fail(error: { message: string } | null, ctx: string) {
  if (error) throw new Error(`[${ctx}] ${error.message}`);
}

export interface AdminReservation {
  id: number; reservation_date: string; start_time: string; status: string; source: string; notes: string | null;
  whatsapp_status: string; cancelled_by: string | null; name: string; phone: string;
}

export async function stats(): Promise<{ today_count: number; week_count: number; new_online: number }> {
  const { data, error } = await serviceClient().rpc('es_admin_stats');
  fail(error, 'stats');
  return (data as { today_count: number; week_count: number; new_online: number }[])[0];
}

export async function dayReservations(ymd: string): Promise<AdminReservation[]> {
  const { data, error } = await serviceClient().from('reservations')
    .select('id,reservation_date,start_time,status,source,notes,whatsapp_status,cancelled_by,customers(name,phone)')
    .eq('reservation_date', ymd);
  fail(error, 'day_reservations');
  return ((data ?? []) as unknown as (AdminReservation & { customers: { name: string; phone: string } })[])
    .map((r) => ({ ...r, id: Number(r.id), start_time: r.start_time.slice(0, 5), name: r.customers.name, phone: r.customers.phone }))
    // Confirmées d'abord, puis par heure (comme la version PHP).
    .sort((a, b) => Number(a.status === 'cancelled') - Number(b.status === 'cancelled') || a.start_time.localeCompare(b.start_time));
}

export async function listReservations(f: { from: string | null; to: string | null; status: string; q: string }, limit: number, offset: number) {
  const { data, error } = await serviceClient().rpc('es_admin_reservations', {
    p_from: f.from, p_to: f.to, p_status: f.status, p_q: f.q, p_limit: limit, p_offset: offset,
  });
  fail(error, 'list_reservations');
  const rows = (data ?? []) as (AdminReservation & { total: number })[];
  return { rows: rows.map((r) => ({ ...r, id: Number(r.id), start_time: r.start_time.slice(0, 5) })), total: Number(rows[0]?.total ?? 0) };
}

export async function countReservations(f: { from: string | null; to: string | null; status: string; q: string }): Promise<number> {
  const { rows, total } = await listReservations(f, 1, 0);
  return rows.length ? total : 0;
}

export interface AdminClient {
  id: number; name: string; phone: string; created_at: string; confirmed_count: number; cancelled_count: number;
  last_visit: string | null; next_visit: string | null;
}

export async function listClients(q: string, limit: number, offset: number) {
  const { data, error } = await serviceClient().rpc('es_admin_clients', { p_q: q, p_limit: limit, p_offset: offset });
  fail(error, 'list_clients');
  const rows = (data ?? []) as (AdminClient & { total: number })[];
  return { rows, total: Number(rows[0]?.total ?? 0) };
}

export async function countClients(q: string): Promise<number> {
  const { rows, total } = await listClients(q, 1, 0);
  return rows.length ? total : 0;
}

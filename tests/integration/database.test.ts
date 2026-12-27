/**
 * Tests d'intégration sur la base de test LOCALE (pile Supabase locale).
 * Vérifie les garanties de la base : double réservation impossible même en
 * simultané, RLS, validation d'abonnement atomique, annulation par clé.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { loadLocalEnv } from '../support/env';

const local = loadLocalEnv();
const d = local ? describe : describe.skip;

d('base de données (Supabase local)', async () => {
  const { serviceClient } = await import('@/lib/supabase/admin');
  const repo = await import('@/features/booking/repo');
  const subs = await import('@/features/subscriptions/repo');
  const { SlotTakenError } = await import('@/features/booking/rules');
  const notify = await import('@/services/notify');
  const db = serviceClient();

  beforeAll(async () => {
    // Base de test isolée : on repart de zéro (tables métier uniquement).
    for (const table of ['notifications', 'reservations', 'subscription_slots', 'subscriptions', 'customers', 'login_attempts']) {
      const { error } = await db.from(table).delete().gte('id', 0);
      if (error) throw new Error(`${table}: ${error.message}`);
    }
  });

  it('20 réservations simultanées du même créneau : une seule réussit', async () => {
    const results = await Promise.allSettled(Array.from({ length: 20 }, (_, i) =>
      repo.createReservation(`Client ${i}`, `2223${String(3000000 + i)}`, '2030-03-04', '20:00', 'online')));
    const ok = results.filter((r) => r.status === 'fulfilled');
    const taken = results.filter((r) => r.status === 'rejected' && r.reason instanceof SlotTakenError);
    expect(ok).toHaveLength(1);
    expect(taken).toHaveLength(19);
    const { count } = await db.from('reservations').select('id', { count: 'exact', head: true })
      .eq('reservation_date', '2030-03-04').eq('start_time', '20:00').eq('status', 'confirmed');
    expect(count).toBe(1);
  });

  it('une annulation libère le créneau ; l’admin est soumis à la même règle', async () => {
    const a = await repo.createReservation('Alpha', '22222000001', '2030-03-05', '21:00', 'online');
    await expect(repo.createReservation('Beta', '22222000002', '2030-03-05', '21:00', 'admin')).rejects.toBeInstanceOf(SlotTakenError);
    await repo.cancelReservation(a.id);
    const b = await repo.createReservation('Beta', '22222000002', '2030-03-05', '21:00', 'admin');
    expect(b.id).toBeGreaterThan(a.id);
    // Modifier une réservation vers un créneau pris est refusé.
    const c = await repo.createReservation('Gamma', '22222000003', '2030-03-05', '22:00', 'admin');
    await expect(repo.updateReservation(c.id, 'Gamma', '22222000003', '2030-03-05', '21:00', 'confirmed', null)).rejects.toBeInstanceOf(SlotTakenError);
  });

  it('annulation par le client : seulement avec la bonne clé, une seule fois', async () => {
    const r = await repo.createReservation('Delta', '22222000004', '2030-03-06', '20:00', 'online');
    expect(await repo.findForClient(r.id, '0'.repeat(64))).toBeNull();
    expect(await repo.cancelByClientAtomic(r.id, 'f'.repeat(64))).toBe(false);
    expect(await repo.cancelByClientAtomic(r.id, r.token)).toBe(true);
    expect(await repo.cancelByClientAtomic(r.id, r.token)).toBe(false);
    const row = await repo.findReservation(r.id);
    expect(row?.status).toBe('cancelled');
    expect(row?.cancelled_by).toBe('client');
    // Seule l'empreinte SHA-256 de la clé est stockée.
    const { data } = await db.from('reservations').select('cancel_token_hash').eq('id', r.id).single();
    expect(data!.cancel_token_hash).not.toBe(r.token);
    expect(data!.cancel_token_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('le client existant est mis à jour (même téléphone)', async () => {
    await repo.createReservation('Nom Ancien', '22222000005', '2030-03-07', '20:00', 'online');
    await repo.createReservation('Nom Nouveau', '22222000005', '2030-03-07', '21:00', 'online');
    const { data } = await db.from('customers').select('name').eq('phone', '22222000005');
    expect(data).toEqual([{ name: 'Nom Nouveau' }]);
  });

  it('validation d’abonnement atomique : un conflit annule TOUT', async () => {
    const { data: id } = await db.rpc('es_request_subscription', {
      p_name: 'Abonné', p_phone: '22222000010', p_hours: 2, p_price: 80000, p_start: '2030-04-01', p_weeks: 4,
      p_slots: [{ weekday: 1, time: '20:00' }, { weekday: 4, time: '20:00' }],
    });
    await repo.createReservation('Gêneur', '22222000011', '2030-04-18', '20:00', 'online'); // 3e jeudi pris
    const rows = [
      ...['2030-04-01', '2030-04-08', '2030-04-15', '2030-04-22'].map((date) => ({ date, time: '20:00' })),
      ...['2030-04-04', '2030-04-11', '2030-04-18', '2030-04-25'].map((date) => ({ date, time: '20:00' })),
    ];
    const { error } = await db.rpc('es_validate_subscription', { p_id: id, p_rows: rows });
    expect(error?.code).toBe('23505');
    const { count } = await db.from('reservations').select('id', { count: 'exact', head: true }).eq('subscription_id', id);
    expect(count).toBe(0);
    const { data: sub } = await db.from('subscriptions').select('status').eq('id', id).single();
    expect(sub!.status).toBe('pending');
  });

  it('demande puis validation : 8 réservations ; double validation impossible (même en simultané)', async () => {
    const sub = await subs.requestSubscription('Équipe A', '22 00 00 20', nextDays(5), 2,
      [{ weekday: 2, time: '19:00' }, { weekday: 5, time: '01:00' }]);
    expect(sub.status).toBe('pending');
    expect(sub.price).toBe(80000);
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => subs.validateSubscription(sub.id)));
    const validated = results.filter((r) => r.status === 'fulfilled' && r.value.length === 0);
    expect(validated).toHaveLength(1);
    const { count } = await db.from('reservations').select('id', { count: 'exact', head: true }).eq('subscription_id', sub.id).eq('status', 'confirmed');
    expect(count).toBe(8);
    const after = await subs.findSubscription(sub.id);
    expect(after?.status).toBe('active');
    // Arrêt : les réservations à venir sont annulées.
    expect(await subs.cancelSubscription(sub.id)).toBe(8);
  });

  it('une demande sur un créneau déjà pris est refusée', async () => {
    const start = nextDays(6);
    const grid = await subs.grid(start, 'fr');
    const free = Object.entries(grid.cells).find(([, v]) => v === 'free')![0];
    const [weekday, time] = free.split('-');
    const first = (await import('@/features/subscriptions/rules')).occurrences(start, Number(weekday))[2];
    await repo.createReservation('Occupant', '22222000030', first, time, 'online');
    await expect(subs.requestSubscription('Équipe B', '22222000031', start, 2, [{ weekday: Number(weekday), time }, { weekday: (Number(weekday) + 1) % 7, time: '18:00' }]))
      .rejects.toThrowError('err.sub_taken');
  });

  it('notifications : une seule par évènement (pas de doublon)', async () => {
    const msg = notify.buildReservationMessage('new_reservation', { id: 999999, name: 'X', phone: '22222334455', date: '2030-01-01', time: '20:00' });
    await Promise.all([notify.notifyEvent('new_reservation', 999999, msg), notify.notifyEvent('new_reservation', 999999, msg)]);
    const { data } = await db.from('notifications').select('status').eq('ref_id', 999999);
    expect(data).toHaveLength(1);
  });

  it('RLS : la clé publique ne lit ni n’écrit rien, même les fonctions', async () => {
    const anon = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
    for (const table of ['customers', 'reservations', 'subscriptions', 'opening_hours', 'admin_users', 'push_subscriptions', 'notifications', 'login_attempts']) {
      const { data, error } = await anon.from(table).select('*').limit(1);
      expect(error, table).not.toBeNull();
      expect(data).toBeNull();
    }
    const ins = await anon.from('reservations').insert({ customer_id: 1, reservation_date: '2030-01-01', start_time: '20:00' });
    expect(ins.error).not.toBeNull();
    const rpc = await anon.rpc('es_create_reservation', {
      p_name: 'Pirate', p_phone: '22222999999', p_date: '2030-01-01', p_time: '20:00', p_source: 'online', p_notes: '', p_token_hash: null, p_whatsapp_status: 'none',
    });
    expect(rpc.error?.code).toBe('42501');
  });

  it('limitation des essais', async () => {
    for (let i = 0; i < 3; i++) await repo.recordAttempt('login', '203.0.113.9');
    expect(await repo.attemptsCount('login', '203.0.113.9', 15)).toBe(3);
    await repo.clearAttempts('login', '203.0.113.9');
    expect(await repo.attemptsCount('login', '203.0.113.9', 15)).toBe(0);
  });
});

function nextDays(n: number): string {
  const d = new Date(Date.now() + n * 86400000);
  return d.toISOString().slice(0, 10);
}

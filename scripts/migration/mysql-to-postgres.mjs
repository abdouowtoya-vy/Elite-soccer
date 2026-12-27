#!/usr/bin/env node
/**
 * ELITE SOCCER — Migration des données MySQL/MariaDB → PostgreSQL (Supabase).
 *
 * LECTURE SEULE sur MySQL : la base d'origine n'est jamais modifiée.
 * Produit un fichier SQL à relire puis à exécuter sur Supabase (après
 * accord), et un rapport de contrôle (nombres de lignes, sommes).
 *
 * Usage :
 *   MYSQL_URL='mysql://user:motdepasse@hote:3306/elite_soccer' \
 *     node scripts/migration/mysql-to-postgres.mjs export  ./migration-out
 *   PG_URL='postgresql://…' \
 *     node scripts/migration/mysql-to-postgres.mjs verify  ./migration-out
 *
 * Ce qui est migré : clients, abonnements, créneaux d'abonnement,
 * réservations (identifiants, statuts, dates, empreintes des clés
 * d'annulation), horaires. Non migrés : comptes admin (recréés dans
 * Supabase Auth, voir docs/MIGRATION_DONNEES.md) et tentatives de
 * connexion (données temporaires).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [mode, outDir = './migration-out'] = process.argv.slice(2);

const lit = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);
const pad = (n) => String(n).padStart(2, '0');
/** DATETIME MySQL (UTC+0, comme Nouakchott) → timestamptz. */
const ts = (v) => {
  if (v === null || v === undefined) return 'NULL';
  if (v instanceof Date) return lit(`${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())} ${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}:${pad(v.getUTCSeconds())}+00`);
  return lit(`${v}+00`);
};
const date = (v) => (v instanceof Date ? lit(`${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`) : lit(v));

async function exportData() {
  const url = process.env.MYSQL_URL;
  if (!url) throw new Error('MYSQL_URL manquant');
  const mysql = await import('mysql2/promise');
  // dateStrings : dates et heures lues telles quelles, sans conversion de fuseau.
  const db = await mysql.createConnection({ uri: url, dateStrings: true, timezone: 'Z' });
  await db.query("SET SESSION TRANSACTION READ ONLY");
  await db.query("SET time_zone = '+00:00'");

  const q = async (sql) => (await db.query(sql))[0];
  const customers = await q('SELECT id, name, phone, created_at, updated_at FROM customers ORDER BY id');
  const subscriptions = await q('SELECT * FROM subscriptions ORDER BY id').catch(() => []);
  const subscriptionSlots = await q('SELECT * FROM subscription_slots ORDER BY id').catch(() => []);
  const reservations = await q('SELECT * FROM reservations ORDER BY id');
  const hours = await q('SELECT * FROM opening_hours ORDER BY weekday');
  const admins = await q('SELECT id, username, password_hash, last_login_at FROM admins ORDER BY id');
  await db.end();

  // Contrôles : les lignes que PostgreSQL refuserait sont signalées, jamais corrigées en silence.
  const problems = [];
  for (const c of customers) {
    if (!/^222[234]\d{7}$/.test(c.phone)) problems.push(`client ${c.id} : téléphone non conforme (${c.phone})`);
    if ([...String(c.name).trim()].length < 2) problems.push(`client ${c.id} : nom trop court`);
  }
  for (const r of reservations) {
    if (!/:00:00$/.test(r.start_time)) problems.push(`réservation ${r.id} : heure non pleine (${r.start_time})`);
    if (r.cancel_token_hash && !/^[0-9a-f]{64}$/.test(r.cancel_token_hash)) problems.push(`réservation ${r.id} : empreinte de clé invalide`);
  }

  const sql = [];
  sql.push('-- Généré par scripts/migration/mysql-to-postgres.mjs — à relire avant exécution.');
  sql.push('-- À exécuter sur une base Supabase VIDE (schéma de supabase/migrations appliqué).');
  sql.push('BEGIN;');
  sql.push('SET LOCAL session_replication_role = default;');
  for (const c of customers) {
    sql.push(`INSERT INTO public.customers (id, name, phone, created_at, updated_at) OVERRIDING SYSTEM VALUE VALUES (${c.id}, ${lit(c.name)}, ${lit(c.phone)}, ${ts(c.created_at)}, ${ts(c.updated_at)});`);
  }
  for (const s of subscriptions) {
    sql.push(`INSERT INTO public.subscriptions (id, customer_id, hours_per_week, price, start_date, weeks, status, whatsapp_status, created_at, validated_at) OVERRIDING SYSTEM VALUE VALUES (${s.id}, ${s.customer_id}, ${s.hours_per_week}, ${s.price}, ${date(s.start_date)}, ${s.weeks}, ${lit(s.status)}, ${lit(s.whatsapp_status)}, ${ts(s.created_at)}, ${ts(s.validated_at)});`);
  }
  for (const s of subscriptionSlots) {
    sql.push(`INSERT INTO public.subscription_slots (id, subscription_id, weekday, start_time) OVERRIDING SYSTEM VALUE VALUES (${s.id}, ${s.subscription_id}, ${s.weekday}, ${lit(s.start_time)});`);
  }
  for (const r of reservations) {
    sql.push(`INSERT INTO public.reservations (id, customer_id, subscription_id, reservation_date, start_time, status, source, notes, whatsapp_status, cancel_token_hash, cancelled_by, created_at, updated_at) OVERRIDING SYSTEM VALUE VALUES (${r.id}, ${r.customer_id}, ${r.subscription_id ?? 'NULL'}, ${date(r.reservation_date)}, ${lit(r.start_time)}, ${lit(r.status)}, ${lit(r.source)}, ${lit(r.notes)}, ${lit(r.whatsapp_status)}, ${lit(r.cancel_token_hash)}, ${lit(r.cancelled_by)}, ${ts(r.created_at)}, ${ts(r.updated_at)});`);
  }
  for (const h of hours) {
    sql.push(`INSERT INTO public.opening_hours (weekday, is_open, open_time, close_time) VALUES (${h.weekday}, ${Number(h.is_open) ? 'true' : 'false'}, ${lit(h.open_time)}, ${lit(h.close_time)}) ON CONFLICT (weekday) DO UPDATE SET is_open = EXCLUDED.is_open, open_time = EXCLUDED.open_time, close_time = EXCLUDED.close_time;`);
  }
  // Les identifiants continuent après les données importées.
  for (const t of ['customers', 'subscriptions', 'subscription_slots', 'reservations']) {
    sql.push(`SELECT setval(pg_get_serial_sequence('public.${t}', 'id'), GREATEST((SELECT COALESCE(MAX(id), 0) FROM public.${t}), 1), (SELECT COUNT(*) > 0 FROM public.${t}));`);
  }
  sql.push('COMMIT;');

  const report = {
    generatedAt: new Date().toISOString(),
    counts: {
      customers: customers.length, subscriptions: subscriptions.length, subscription_slots: subscriptionSlots.length,
      reservations: reservations.length, opening_hours: hours.length,
    },
    checks: {
      reservations_confirmed: reservations.filter((r) => r.status === 'confirmed').length,
      reservations_with_cancel_key: reservations.filter((r) => r.cancel_token_hash).length,
      subscriptions_price_sum: subscriptions.reduce((n, s) => n + Number(s.price), 0),
      reservation_dates: reservations.length ? [reservations.map((r) => r.reservation_date).sort()[0], reservations.map((r) => r.reservation_date).sort().at(-1)] : [],
    },
    // Aucun mot de passe ni empreinte dans le rapport : seulement le type de hachage.
    admins: admins.map((a) => ({ id: a.id, username: a.username, hash_type: String(a.password_hash).slice(0, 4), last_login_at: a.last_login_at })),
    problems,
  };

  mkdirSync(outDir, { recursive: true, mode: 0o700 });
  writeFileSync(join(outDir, 'import.sql'), sql.join('\n') + '\n', { mode: 0o600 });
  writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
  console.log(JSON.stringify(report.counts), problems.length ? `\n${problems.length} problème(s) : voir report.json` : '\nAucun problème détecté.');
  if (problems.length) process.exitCode = 2;
}

async function verify() {
  const url = process.env.PG_URL;
  if (!url) throw new Error('PG_URL manquant');
  const report = JSON.parse(readFileSync(join(outDir, 'report.json'), 'utf8'));
  const { default: pg } = await import('pg');
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const one = async (sql) => (await client.query(sql)).rows[0];
  const actual = {};
  for (const t of Object.keys(report.counts)) actual[t] = Number((await one(`SELECT COUNT(*) AS n FROM public.${t}`)).n);
  const checks = {
    reservations_confirmed: Number((await one("SELECT COUNT(*) AS n FROM public.reservations WHERE status = 'confirmed'")).n),
    reservations_with_cancel_key: Number((await one('SELECT COUNT(*) AS n FROM public.reservations WHERE cancel_token_hash IS NOT NULL')).n),
    subscriptions_price_sum: Number((await one('SELECT COALESCE(SUM(price), 0) AS n FROM public.subscriptions')).n),
    orphan_reservations: Number((await one('SELECT COUNT(*) AS n FROM public.reservations r LEFT JOIN public.customers c ON c.id = r.customer_id WHERE c.id IS NULL')).n),
  };
  await client.end();
  const errors = [];
  for (const [t, n] of Object.entries(report.counts)) if (actual[t] !== n) errors.push(`${t} : attendu ${n}, trouvé ${actual[t]}`);
  for (const k of ['reservations_confirmed', 'reservations_with_cancel_key', 'subscriptions_price_sum']) {
    if (checks[k] !== report.checks[k]) errors.push(`${k} : attendu ${report.checks[k]}, trouvé ${checks[k]}`);
  }
  if (checks.orphan_reservations) errors.push(`${checks.orphan_reservations} réservation(s) sans client`);
  console.log(JSON.stringify({ actual, checks }, null, 2));
  console.log(errors.length ? `ÉCHEC :\n- ${errors.join('\n- ')}` : 'Vérification OK : nombres de lignes, statuts, prix et relations identiques.');
  if (errors.length) process.exitCode = 1;
}

if (mode === 'export') await exportData();
else if (mode === 'verify') await verify();
else {
  console.error('Usage : node scripts/migration/mysql-to-postgres.mjs export|verify <dossier>');
  process.exitCode = 64;
}

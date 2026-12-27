-- =====================================================================
-- ELITE SOCCER — Fonctions atomiques (transactions PostgreSQL)
-- Appelées uniquement par le serveur (service_role).
-- Une violation de l'index unique (code 23505) signifie « créneau déjà
-- pris » : toute la transaction est annulée.
-- =====================================================================

-- Crée le client ou met à jour son nom ; retourne son id.
create or replace function public.es_upsert_customer(p_name text, p_phone text)
returns bigint language sql set search_path = '' as $$
  insert into public.customers (name, phone) values (p_name, p_phone)
  on conflict (phone) do update set name = excluded.name
  returning id;
$$;

-- Réservation confirmée (en ligne ou admin), client inclus, en une transaction.
create or replace function public.es_create_reservation(
  p_name text, p_phone text, p_date date, p_time time,
  p_source text, p_notes text, p_token_hash text, p_whatsapp_status text
) returns bigint language plpgsql set search_path = '' as $$
declare
  v_customer bigint;
  v_id bigint;
begin
  v_customer := public.es_upsert_customer(p_name, p_phone);
  insert into public.reservations
    (customer_id, reservation_date, start_time, source, notes, whatsapp_status, cancel_token_hash)
  values
    (v_customer, p_date, p_time, p_source, nullif(p_notes, ''), p_whatsapp_status, p_token_hash)
  returning id into v_id;
  return v_id;
end $$;

-- Modification par l'admin (mêmes garanties anti-doublon).
create or replace function public.es_update_reservation(
  p_id bigint, p_name text, p_phone text, p_date date, p_time time, p_status text, p_notes text
) returns void language plpgsql set search_path = '' as $$
declare
  v_customer bigint;
  v_status text := case when p_status = 'cancelled' then 'cancelled' else 'confirmed' end;
begin
  v_customer := public.es_upsert_customer(p_name, p_phone);
  update public.reservations
     set customer_id = v_customer,
         reservation_date = p_date,
         start_time = p_time,
         status = v_status,
         notes = nullif(p_notes, ''),
         cancelled_by = case when v_status = 'cancelled' then coalesce(cancelled_by, 'admin') else null end
   where id = p_id;
  if not found then
    raise exception 'reservation_not_found' using errcode = 'P0002';
  end if;
end $$;

-- Annulation par le client : uniquement avec la bonne clé et si la
-- réservation est encore confirmée (vérification et écriture atomiques).
create or replace function public.es_cancel_by_client(p_id bigint, p_token_hash text)
returns setof public.reservations language sql set search_path = '' as $$
  update public.reservations
     set status = 'cancelled', cancelled_by = 'client'
   where id = p_id and cancel_token_hash = p_token_hash and status = 'confirmed'
  returning *;
$$;

-- Demande d'abonnement « en attente » : client + abonnement + créneaux.
-- p_slots : [{"weekday": 1, "time": "20:00"}, …]
create or replace function public.es_request_subscription(
  p_name text, p_phone text, p_hours int, p_price int, p_start date, p_weeks int, p_slots jsonb
) returns bigint language plpgsql set search_path = '' as $$
declare
  v_customer bigint;
  v_id bigint;
begin
  v_customer := public.es_upsert_customer(p_name, p_phone);
  insert into public.subscriptions (customer_id, hours_per_week, price, start_date, weeks, whatsapp_status)
  values (v_customer, p_hours, p_price, p_start, p_weeks, 'pending')
  returning id into v_id;

  insert into public.subscription_slots (subscription_id, weekday, start_time)
  select v_id, (s ->> 'weekday')::smallint, (s ->> 'time')::time
    from jsonb_array_elements(p_slots) s;
  return v_id;
end $$;

-- Validation : crée TOUTES les réservations des semaines de l'abonnement
-- en une transaction. Le verrou FOR UPDATE + le contrôle du statut
-- empêchent une double validation. Un seul conflit annule tout.
-- p_rows : [{"date": "2027-01-04", "time": "20:00"}, …] (calculé par le serveur)
create or replace function public.es_validate_subscription(p_id bigint, p_rows jsonb)
returns int language plpgsql set search_path = '' as $$
declare
  v_sub public.subscriptions;
  v_count int;
begin
  select * into v_sub from public.subscriptions where id = p_id for update;
  if not found or v_sub.status <> 'pending' then
    raise exception 'subscription_not_pending' using errcode = 'P0001';
  end if;

  insert into public.reservations (customer_id, subscription_id, reservation_date, start_time, source, notes)
  select v_sub.customer_id, p_id, (r ->> 'date')::date, (r ->> 'time')::time, 'subscription', 'Abonnement n°' || p_id
    from jsonb_array_elements(p_rows) r;
  get diagnostics v_count = row_count;

  update public.subscriptions set status = 'active', validated_at = now() where id = p_id;
  return v_count;
end $$;

create or replace function public.es_reject_subscription(p_id bigint)
returns void language sql set search_path = '' as $$
  update public.subscriptions set status = 'rejected' where id = p_id and status = 'pending';
$$;

-- Arrêt : l'abonnement passe « arrêté » et ses réservations à venir
-- (à partir d'aujourd'hui, heure de Nouakchott) sont annulées.
create or replace function public.es_cancel_subscription(p_id bigint)
returns int language plpgsql set search_path = '' as $$
declare
  v_count int;
begin
  update public.subscriptions set status = 'cancelled' where id = p_id and status = 'active';
  update public.reservations
     set status = 'cancelled', cancelled_by = 'admin'
   where subscription_id = p_id and status = 'confirmed'
     and reservation_date >= (now() at time zone 'Africa/Nouakchott')::date;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Limitation des essais : nombre d'essais récents (et nettoyage > 1 jour).
create or replace function public.es_attempts_count(p_kind text, p_ip text, p_window_minutes int)
returns int language plpgsql set search_path = '' as $$
declare
  v_count int;
begin
  delete from public.login_attempts where attempted_at < now() - interval '1 day';
  select count(*) into v_count from public.login_attempts
   where kind = p_kind and ip = p_ip and attempted_at > now() - make_interval(mins => p_window_minutes);
  return v_count;
end $$;

-- ---------------------------------------------------------------------
-- Lectures de l'espace admin
-- ---------------------------------------------------------------------
create or replace function public.es_like_pattern(p_q text)
returns text language sql immutable set search_path = '' as $$
  select '%' || replace(replace(replace(p_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
$$;

create or replace function public.es_admin_stats()
returns table (today_count int, week_count int, new_online int)
language sql stable set search_path = '' as $$
  with t as (select (now() at time zone 'Africa/Nouakchott')::date as d)
  select
    (select count(*) from public.reservations, t where status = 'confirmed' and reservation_date = t.d)::int,
    (select count(*) from public.reservations, t where status = 'confirmed' and reservation_date between t.d and t.d + 6)::int,
    (select count(*) from public.reservations where source = 'online' and created_at >= now() - interval '24 hours')::int;
$$;

create or replace function public.es_admin_reservations(
  p_from date, p_to date, p_status text, p_q text, p_limit int, p_offset int
) returns table (
  id bigint, reservation_date date, start_time time, status text, source text, notes text,
  whatsapp_status text, cancelled_by text, name text, phone text, total bigint
) language sql stable set search_path = '' as $$
  select r.id, r.reservation_date, r.start_time, r.status, r.source, r.notes::text,
         r.whatsapp_status, r.cancelled_by, c.name::text, c.phone::text,
         count(*) over () as total
    from public.reservations r join public.customers c on c.id = r.customer_id
   where (p_from is null or r.reservation_date >= p_from)
     and (p_to is null or r.reservation_date <= p_to)
     and (coalesce(p_status, '') = '' or r.status = p_status)
     and (coalesce(p_q, '') = ''
          or c.name ilike public.es_like_pattern(p_q)
          or c.phone like case when regexp_replace(p_q, '\D', '', 'g') <> ''
                               then '%' || regexp_replace(p_q, '\D', '', 'g') || '%'
                               else public.es_like_pattern(p_q) end)
   order by r.reservation_date desc, r.start_time asc
   limit p_limit offset p_offset;
$$;

create or replace function public.es_admin_clients(p_q text, p_limit int, p_offset int)
returns table (
  id bigint, name text, phone text, created_at timestamptz,
  confirmed_count int, cancelled_count int, last_visit date, next_visit date, total bigint
) language sql stable set search_path = '' as $$
  with t as (select (now() at time zone 'Africa/Nouakchott')::date as d)
  select c.id, c.name::text, c.phone::text, c.created_at,
         count(*) filter (where r.status = 'confirmed')::int,
         count(*) filter (where r.status = 'cancelled')::int,
         max(r.reservation_date) filter (where r.status = 'confirmed' and r.reservation_date <= t.d),
         min(r.reservation_date) filter (where r.status = 'confirmed' and r.reservation_date >= t.d),
         count(*) over () as total
    from public.customers c
    cross join t
    left join public.reservations r on r.customer_id = c.id
   where coalesce(p_q, '') = ''
      or c.name ilike public.es_like_pattern(p_q)
      or c.phone like case when regexp_replace(p_q, '\D', '', 'g') <> ''
                           then '%' || regexp_replace(p_q, '\D', '', 'g') || '%'
                           else public.es_like_pattern(p_q) end
   group by c.id, t.d
   order by count(*) filter (where r.status = 'confirmed') desc, c.name
   limit p_limit offset p_offset;
$$;

create or replace function public.es_admin_subscriptions(p_status text)
returns table (
  id bigint, customer_id bigint, hours_per_week int, price int, start_date date, weeks int,
  status text, whatsapp_status text, created_at timestamptz, validated_at timestamptz,
  name text, phone text, upcoming int, slots jsonb
) language sql stable set search_path = '' as $$
  select s.id, s.customer_id, s.hours_per_week::int, s.price, s.start_date, s.weeks::int,
         s.status, s.whatsapp_status, s.created_at, s.validated_at, c.name::text, c.phone::text,
         (select count(*) from public.reservations r
           where r.subscription_id = s.id and r.status = 'confirmed'
             and r.reservation_date >= (now() at time zone 'Africa/Nouakchott')::date)::int,
         coalesce((select jsonb_agg(jsonb_build_object('weekday', ss.weekday, 'time', to_char(ss.start_time, 'HH24:MI'))
                     order by (ss.weekday + 6) % 7, ss.start_time)
                     from public.subscription_slots ss where ss.subscription_id = s.id), '[]'::jsonb)
    from public.subscriptions s join public.customers c on c.id = s.customer_id
   where coalesce(p_status, '') = '' or s.status = p_status
   order by (s.status = 'pending') desc, s.created_at desc
   limit 200;
$$;

-- ---------------------------------------------------------------------
-- Droits : uniquement service_role (jamais anon / authenticated).
-- ---------------------------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname like 'es\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

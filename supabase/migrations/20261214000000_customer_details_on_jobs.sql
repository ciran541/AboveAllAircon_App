-- Customer details live on the job.
--
-- Every job is a new customer for this business, so the separate customers
-- table (20260330120000_track_a_crm.sql) only added indirection: a two-step
-- search, a customer picker that downloaded the whole table, calendar
-- re-syncs fanned out from customer edits, and phone matching in the booking
-- RPC. This moves name / phone / email / address / unit type onto jobs.
--
-- Safe to run BEFORE the matching app deploy: the bridge triggers at the end
-- keep the new columns filled while the old code still writes customer_id.
-- EXCEPT bot bookings, which the old code then shows without a name or address:
-- run 20261215000000_bridge_bot_bookings.sql straight after this one.
-- A later cleanup migration drops the triggers, jobs.customer_id and the
-- customers table once the new code has been live for a while.

-- ── 1. Columns ────────────────────────────────────────────────────────────────

alter table public.jobs
  add column if not exists customer_name      text,
  add column if not exists customer_phone     text,
  add column if not exists customer_email     text,
  add column if not exists customer_address   text,
  add column if not exists customer_unit_type text;

-- Same values customers.unit_type allows (20260407000000_workflow_redesign.sql).
alter table public.jobs drop constraint if exists jobs_customer_unit_type_check;
alter table public.jobs
  add constraint jobs_customer_unit_type_check
  check (customer_unit_type in ('BTO', 'Resale', 'Condo', 'Landed', 'Commercial'));

-- ── 2. Backfill ───────────────────────────────────────────────────────────────

update public.jobs j
   set customer_name      = c.name,
       customer_phone     = c.phone,
       customer_email     = c.email,
       customer_address   = c.address,
       customer_unit_type = c.unit_type
  from public.customers c
 where c.id = j.customer_id
   and j.customer_name is null;

-- ── 3. Search ─────────────────────────────────────────────────────────────────
-- The jobs search ORs ilike '%q%' across these; trigram indexes keep it off a
-- sequential scan. pg_trgm is already enabled (20260417000001).

create index if not exists idx_jobs_customer_name_trgm
  on public.jobs using gin (customer_name gin_trgm_ops);
create index if not exists idx_jobs_customer_phone_trgm
  on public.jobs using gin (customer_phone gin_trgm_ops);
create index if not exists idx_jobs_customer_address_trgm
  on public.jobs using gin (customer_address gin_trgm_ops);

-- ── 4. Booking RPC ────────────────────────────────────────────────────────────
-- Same signature and return shape as 20260819000000_booking_api.sql, except
-- that contact details go straight onto the job: no customer lookup, no
-- customer row. customer_id is always null now, customer_created always true.

create or replace function public.book_site_visit(
  p_idempotency_key text,
  p_visit_date      date,
  p_visit_time      text,
  p_window_start    text,
  p_window_end      text,
  p_slot_capacity   integer,
  p_day_capacity    integer,
  p_customer        jsonb,
  p_job             jsonb,
  p_created_by      uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing   public.jobs%rowtype;
  v_slot_count integer;
  v_day_count  integer;
  v_job_id     uuid;
begin
  perform pg_advisory_xact_lock(
    hashtextextended(p_visit_date::text || 'T' || coalesce(p_visit_time, ''), 0)
  );

  select * into v_existing
    from public.jobs
   where booking_idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object(
      'status', 'duplicate',
      'job_id', v_existing.id,
      'customer_id', null
    );
  end if;

  select slot_count, day_count
    into v_slot_count, v_day_count
    from public.site_visit_slot_usage(p_visit_date, p_window_start, p_window_end);

  if v_slot_count >= p_slot_capacity or v_day_count >= p_day_capacity then
    return jsonb_build_object(
      'status', 'slot_taken',
      'slot_count', v_slot_count,
      'day_count', v_day_count
    );
  end if;

  insert into public.jobs (
    created_by, stage, status,
    customer_name, customer_phone, customer_address, customer_unit_type,
    service_type, ac_brand, unit_count,
    visit_date, visit_time, visit_phone,
    source, internal_notes, booking_idempotency_key
  )
  values (
    p_created_by,
    coalesce(nullif(p_job->>'stage', ''), 'Site Visit Scheduled'),
    'open',
    nullif(btrim(coalesce(p_customer->>'name', '')), ''),
    nullif(btrim(coalesce(p_customer->>'phone', '')), ''),
    nullif(btrim(coalesce(p_customer->>'address', '')), ''),
    nullif(btrim(coalesce(p_customer->>'unit_type', '')), ''),
    nullif(p_job->>'service_type', ''),
    nullif(p_job->>'ac_brand', ''),
    nullif(p_job->>'unit_count', '')::integer,
    p_visit_date,
    p_visit_time,
    nullif(p_job->>'visit_phone', ''),
    nullif(p_job->>'source', ''),
    nullif(p_job->>'internal_notes', ''),
    p_idempotency_key
  )
  returning id into v_job_id;

  return jsonb_build_object(
    'status', 'created',
    'job_id', v_job_id,
    'customer_id', null,
    'customer_created', true
  );

exception
  when unique_violation then
    select * into v_existing
      from public.jobs
     where booking_idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object(
        'status', 'duplicate',
        'job_id', v_existing.id,
        'customer_id', null
      );
    end if;
    raise;
end;
$$;

-- ── 5. Bridge triggers (temporary) ────────────────────────────────────────────
-- Until the new app code is deployed, the old code still creates customers
-- rows and links them by customer_id. These copy those details onto the job so
-- nothing saved in the gap is missing them. Dropped by the cleanup migration.

create or replace function public.jobs_copy_customer_details()
returns trigger
language plpgsql
as $$
begin
  if new.customer_id is not null and new.customer_name is null then
    select c.name, c.phone, c.email, c.address, c.unit_type
      into new.customer_name, new.customer_phone, new.customer_email,
           new.customer_address, new.customer_unit_type
      from public.customers c
     where c.id = new.customer_id;
  end if;
  return new;
end;
$$;

drop trigger if exists jobs_copy_customer_details on public.jobs;
create trigger jobs_copy_customer_details
  before insert or update of customer_id on public.jobs
  for each row execute function public.jobs_copy_customer_details();

-- Edits made on the old Customers page during the gap.
create or replace function public.customers_push_details_to_jobs()
returns trigger
language plpgsql
as $$
begin
  update public.jobs
     set customer_name      = new.name,
         customer_phone     = new.phone,
         customer_email     = new.email,
         customer_address   = new.address,
         customer_unit_type = new.unit_type
   where customer_id = new.id;
  return new;
end;
$$;

drop trigger if exists customers_push_details_to_jobs on public.customers;
create trigger customers_push_details_to_jobs
  after update on public.customers
  for each row execute function public.customers_push_details_to_jobs();

-- Keep WhatsApp-bot bookings readable by the OLD app until the new one is live.
--
-- 20261214000000 made book_site_visit write contact details straight onto the
-- job and stop creating a customers row. The deployed code still reads them
-- through customer_id, so a bot booking made after that migration and before
-- the new deploy shows no name or address, and its Google Calendar event says
-- "N/A | N/A". This gives those bookings a customers row again.
--
-- Safe to run at any time, and more than once. The new code ignores
-- customer_id. Dropped with the other bridge triggers by the cleanup migration.

-- 1. New bot bookings, from now on.
create or replace function public.jobs_link_customer_for_old_app()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.customer_id is null
     and new.booking_idempotency_key is not null
     and new.customer_name is not null then
    insert into public.customers (name, phone, address, unit_type)
    values (new.customer_name, new.customer_phone, new.customer_address, new.customer_unit_type)
    returning id into new.customer_id;
  end if;
  return new;
end;
$$;

drop trigger if exists jobs_link_customer_for_old_app on public.jobs;
create trigger jobs_link_customer_for_old_app
  before insert on public.jobs
  for each row execute function public.jobs_link_customer_for_old_app();

-- 2. Bot bookings already made in the gap: link them, and queue their calendar
--    event to be rewritten. The last line shows how many needed it.
do $$
declare
  v_job         record;
  v_customer_id uuid;
  v_fixed       integer := 0;
begin
  for v_job in
    select id, customer_name, customer_phone, customer_address, customer_unit_type
      from public.jobs
     where customer_id is null
       and booking_idempotency_key is not null
       and customer_name is not null
  loop
    insert into public.customers (name, phone, address, unit_type)
    values (v_job.customer_name, v_job.customer_phone, v_job.customer_address, v_job.customer_unit_type)
    returning id into v_customer_id;

    update public.jobs set customer_id = v_customer_id where id = v_job.id;
    perform public.enqueue_sync(v_job.id, 'calendar');
    v_fixed := v_fixed + 1;
  end loop;
  raise notice 'Bot bookings repaired: %', v_fixed;
end;
$$;

-- 3. Check: the first two numbers should be equal, the third should be 0.
select count(*)                                                       as jobs_with_old_customer,
       count(*) filter (where customer_name is not null)              as copied_onto_job,
       (select count(*) from public.jobs
         where customer_id is null and booking_idempotency_key is not null) as bot_bookings_unlinked
  from public.jobs
 where customer_id is not null;

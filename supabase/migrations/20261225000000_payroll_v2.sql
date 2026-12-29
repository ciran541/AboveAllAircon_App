-- Payroll redesign: approve and pay each month, log time off day by day,
-- salary advances and deductions, and pay changes that start from a month.
--
-- Run this BEFORE deploying the app update. It includes everything from
-- 20261224000000_leave_and_mc_days.sql, so it works whether or not that one was
-- run. Safe to run more than once. Payslips already made keep their amounts.

begin;

-- ── 1. Leave and MC, one row per day ────────────────────────────────────────
create table if not exists public.time_off_entries (
  id          uuid primary key default gen_random_uuid(),
  worker_id   uuid not null references public.workers(id) on delete cascade,
  kind        text not null check (kind in ('leave', 'mc')),
  entry_date  date not null,
  days        numeric(4,1) not null,
  notes       text default '',
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);

create index if not exists idx_time_off_entries_worker_date on public.time_off_entries (worker_id, entry_date);

-- "3 days from Monday" becomes three rows, skipping Sundays, so that any single
-- day can be changed on the calendar.
with stretches as (
  delete from public.time_off_entries where days > 1 or extract(dow from entry_date) = 0 returning *
), spread as (
  select s.worker_id, s.kind, s.days, s.notes, s.created_by, s.created_at, d.day::date as day,
         row_number() over (partition by s.id order by d.day) as n
    from stretches s
   cross join lateral generate_series(s.entry_date::timestamp, s.entry_date::timestamp + interval '60 days', interval '1 day') as d(day)
   where extract(dow from d.day) <> 0
)
insert into public.time_off_entries (worker_id, kind, entry_date, days, notes, created_by, created_at)
select worker_id, kind, day, least(1, days - (n - 1)), notes, created_by, created_at
  from spread where n - 1 < days;

alter table public.time_off_entries drop constraint if exists time_off_entries_days_check;
alter table public.time_off_entries drop constraint if exists time_off_one_day;
alter table public.time_off_entries add constraint time_off_one_day check (days in (0.5, 1));

-- ── 2. Advances and other deductions ────────────────────────────────────────
create table if not exists public.deduction_entries (
  id          uuid primary key default gen_random_uuid(),
  worker_id   uuid not null references public.workers(id) on delete cascade,
  entry_date  date not null,
  amount      numeric(10,2) not null check (amount > 0),
  notes       text default '',
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);

create index if not exists idx_deduction_entries_worker_date on public.deduction_entries (worker_id, entry_date);

-- ── 3. Pay by month: a raise from January leaves December alone ─────────────
create table if not exists public.worker_pay_rates (
  worker_id            uuid not null references public.workers(id) on delete cascade,
  from_month           date not null check (extract(day from from_month) = 1),
  basic_salary         numeric(10,2) not null check (basic_salary > 0),
  sunday_ot_multiplier numeric(4,2) not null default 1.5,
  created_at           timestamptz not null default now(),
  primary key (worker_id, from_month)
);

alter table public.workers add column if not exists start_date date;

-- ── 4. Payslips: approved, paid, and what was on them before a correction ───
-- basic_salary stays the basic actually paid; full_basic_salary is the normal
-- monthly one, empty on payslips made before leave was tracked.
alter table public.salary_payslips
  add column if not exists full_basic_salary numeric(10,2),
  add column if not exists leave_days        numeric(4,1)  not null default 0,
  add column if not exists mc_days           numeric(4,1)  not null default 0,
  add column if not exists total_deductions  numeric(10,2) not null default 0,
  add column if not exists approved_at       timestamptz,
  add column if not exists paid_on           date;

create table if not exists public.payslip_versions (
  id          uuid primary key default gen_random_uuid(),
  worker_id   uuid references public.workers(id) on delete set null,
  month       integer not null,
  year        integer not null,
  payslip     jsonb not null,
  reason      text not null default '',
  created_at  timestamptz not null default now()
);

create index if not exists idx_payslip_versions_month on public.payslip_versions (year, month);

-- ── 5. Who can do what (same rules as overtime and payslips) ────────────────
grant select, insert, update, delete on
  public.time_off_entries, public.deduction_entries, public.worker_pay_rates, public.payslip_versions to authenticated;

do $$
declare t text;
begin
  foreach t in array array['time_off_entries', 'deduction_entries', 'worker_pay_rates', 'payslip_versions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', 'Admins full access ' || t, t);
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (auth.uid() in (select id from public.profiles where role = ''admin''))
         with check (auth.uid() in (select id from public.profiles where role = ''admin''))',
      'Admins full access ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Staff read ' || t, t);
    execute format(
      'create policy %I on public.%I for select to authenticated
         using (auth.uid() in (select id from public.profiles where role = ''staff''))',
      'Staff read ' || t, t);
  end loop;
end $$;

drop policy if exists "Staff insert time_off_entries" on public.time_off_entries;
create policy "Staff insert time_off_entries" on public.time_off_entries for insert to authenticated
  with check (auth.uid() in (select id from public.profiles where role = 'staff'));

drop policy if exists "Staff delete own time_off_entries" on public.time_off_entries;
create policy "Staff delete own time_off_entries" on public.time_off_entries for delete to authenticated
  using (created_by = auth.uid() and auth.uid() in (select id from public.profiles where role = 'staff'));

-- ── 6. Saving days: all of them, or none ────────────────────────────────────
-- p_days: [{ worker_id, date, ot_hours?, leave?, mc?, note? }]
-- Sets what a day holds. A part that's left out isn't touched.
-- Runs as the person calling it, so the rules above still apply.
create or replace function public.save_salary_days(p_days jsonb)
returns void
language plpgsql
set search_path = public
as $$
declare
  d        jsonb;
  v_worker uuid;
  v_date   date;
  v_who    text;
  v_note   text;
  v_kind   text;
  v_amount numeric;
begin
  for d in select value from jsonb_array_elements(p_days) loop
    v_worker := (d->>'worker_id')::uuid;
    v_date   := (d->>'date')::date;
    select name into v_who from workers where id = v_worker;
    if not found then raise exception 'That worker no longer exists.'; end if;
    v_who := v_who || ', ' || to_char(v_date, 'FMDD Mon');

    -- Two people saving the same day take turns.
    perform pg_advisory_xact_lock(hashtext(v_worker::text || v_date::text));

    if exists (select 1 from salary_payslips p
                where p.worker_id = v_worker
                  and p.month = extract(month from v_date) and p.year = extract(year from v_date)
                  and (p.approved_at is not null or p.signed_at is not null)) then
      raise exception '%: that month''s pay is already approved. Reopen it in Payroll to make changes.', v_who;
    end if;

    v_note := coalesce(
      d->>'note',
      (select notes from ot_entries where worker_id = v_worker and entry_date = v_date and notes <> '' limit 1),
      (select notes from time_off_entries where worker_id = v_worker and entry_date = v_date and notes <> '' limit 1),
      '');

    if d ? 'ot_hours' then
      v_amount := (d->>'ot_hours')::numeric;
      if v_amount < 0 or v_amount > 24 then raise exception '%: overtime must be between 0 and 24 hours.', v_who; end if;
      delete from ot_entries where worker_id = v_worker and entry_date = v_date;
      if exists (select 1 from ot_entries where worker_id = v_worker and entry_date = v_date) then
        raise exception '%: only an admin can change what someone else added.', v_who;
      end if;
      if v_amount > 0 then
        insert into ot_entries (worker_id, entry_date, hours, notes, created_by) values (v_worker, v_date, v_amount, v_note, auth.uid());
      end if;
    end if;

    foreach v_kind in array array['leave', 'mc'] loop
      if d ? v_kind then
        v_amount := (d->>v_kind)::numeric;
        if v_amount not in (0, 0.5, 1) then raise exception '%: use a full or half day.', v_who; end if;
        if v_amount > 0 and extract(dow from v_date) = 0 then raise exception '%: Sunday is already a day off.', v_who; end if;
        delete from time_off_entries where worker_id = v_worker and entry_date = v_date and kind = v_kind;
        if exists (select 1 from time_off_entries where worker_id = v_worker and entry_date = v_date and kind = v_kind) then
          raise exception '%: only an admin can change what someone else added.', v_who;
        end if;
        if v_amount > 0 then
          insert into time_off_entries (worker_id, kind, entry_date, days, notes, created_by) values (v_worker, v_kind, v_date, v_amount, v_note, auth.uid());
        end if;
      end if;
    end loop;

    if (select coalesce(sum(days), 0) from time_off_entries where worker_id = v_worker and entry_date = v_date) > 1 then
      raise exception '%: leave and MC together can''t be more than one day.', v_who;
    end if;
  end loop;
end $$;

-- ── 7. Correcting an approved payslip, keeping a copy of what it said ───────
create or replace function public.reopen_payslip(p_id uuid, p_reason text)
returns void
language plpgsql
set search_path = public
as $$
declare p salary_payslips;
begin
  select * into p from salary_payslips where id = p_id for update;
  if not found or (p.approved_at is null and p.signed_at is null) then
    raise exception 'This payslip is already open.';
  end if;
  insert into payslip_versions (worker_id, month, year, payslip, reason)
  values (p.worker_id, p.month, p.year, to_jsonb(p), coalesce(p_reason, ''));
  update salary_payslips
     set approved_at = null, signed_at = null, signature_data = null, paid_on = null
   where id = p_id;
end $$;

revoke all on function public.save_salary_days(jsonb), public.reopen_payslip(uuid, text) from public, anon;
grant execute on function public.save_salary_days(jsonb), public.reopen_payslip(uuid, text) to authenticated;

commit;

-- Let the API see the changes straight away.
notify pgrst, 'reload schema';

-- Leave and MC days per worker, and what they did to each payslip.
-- Run this BEFORE deploying the app update that adds the two buttons.
-- Safe to run more than once. Existing payslips are not changed.

create table if not exists public.time_off_entries (
  id          uuid primary key default gen_random_uuid(),
  worker_id   uuid not null references public.workers(id) on delete cascade,
  kind        text not null check (kind in ('leave', 'mc')),
  entry_date  date not null,                      -- first day off
  days        numeric(4,1) not null check (days > 0 and days <= 31 and days * 2 = floor(days * 2)),
  notes       text default '',
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);

create index if not exists idx_time_off_entries_worker_date on public.time_off_entries (worker_id, entry_date);

grant select, insert, update, delete on public.time_off_entries to authenticated;
alter table public.time_off_entries enable row level security;

-- Same rules as overtime: admins everything; staff read, add, and delete their own.
drop policy if exists "Admins full access time_off_entries" on public.time_off_entries;
create policy "Admins full access time_off_entries" on public.time_off_entries for all to authenticated
  using (auth.uid() in (select id from public.profiles where role = 'admin'))
  with check (auth.uid() in (select id from public.profiles where role = 'admin'));

drop policy if exists "Staff read time_off_entries" on public.time_off_entries;
create policy "Staff read time_off_entries" on public.time_off_entries for select to authenticated
  using (auth.uid() in (select id from public.profiles where role = 'staff'));

drop policy if exists "Staff insert time_off_entries" on public.time_off_entries;
create policy "Staff insert time_off_entries" on public.time_off_entries for insert to authenticated
  with check (auth.uid() in (select id from public.profiles where role = 'staff'));

drop policy if exists "Staff delete own time_off_entries" on public.time_off_entries;
create policy "Staff delete own time_off_entries" on public.time_off_entries for delete to authenticated
  using (created_by = auth.uid() and auth.uid() in (select id from public.profiles where role = 'staff'));

-- basic_salary stays what it always was: the basic actually paid (Finalised basic).
-- full_basic_salary is the normal monthly basic; empty on payslips made before this.
alter table public.salary_payslips
  add column if not exists full_basic_salary numeric(10,2),
  add column if not exists leave_days        numeric(4,1) not null default 0,
  add column if not exists mc_days           numeric(4,1) not null default 0;

-- Let the API see the new table and columns straight away.
notify pgrst, 'reload schema';

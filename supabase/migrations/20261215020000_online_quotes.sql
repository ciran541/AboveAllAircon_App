-- Online quotes: a private link where the customer reads and accepts a quote.
--
-- Each row is one link sent to one customer, holding a frozen copy (snapshot)
-- of what they were shown. Only the server touches this table: RLS is on with
-- no policies, and both functions are service-role only.

create table if not exists public.quote_links (
  id              uuid primary key default gen_random_uuid(),
  job_id          uuid not null references public.jobs(id) on delete cascade,
  -- 32 random bytes; the only thing that opens the page.
  token           text not null unique check (length(token) >= 40),
  snapshot        jsonb not null,
  amount          numeric(12,2) not null check (amount > 0),
  deposit         numeric(12,2) not null check (deposit >= 0 and deposit <= amount),
  pay_to          text not null check (pay_to in ('above_all', 'letswork')),
  expires_on      date not null,
  created_by      uuid,
  created_at      timestamptz not null default now(),
  first_viewed_at timestamptz,
  accepted_at     timestamptz,
  accepted_name   text,
  -- Set when a newer link replaces this one.
  superseded_at   timestamptz
);

alter table public.quote_links enable row level security;
revoke all on public.quote_links from anon, authenticated;

-- At most one live link per job.
create unique index if not exists quote_links_one_live_per_job
  on public.quote_links (job_id) where superseded_at is null;
create index if not exists quote_links_accepted
  on public.quote_links (accepted_at desc) where accepted_at is not null and superseded_at is null;

-- Replaces a job's live link with a new one, in one transaction, so a failure
-- can never leave the customer holding a dead link and no replacement.
create or replace function public.create_quote_link(
  p_job_id uuid, p_token text, p_snapshot jsonb, p_amount numeric, p_deposit numeric,
  p_pay_to text, p_expires_on date, p_created_by uuid
)
returns public.quote_links
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.quote_links;
begin
  perform 1 from public.jobs where id = p_job_id for update;
  update public.quote_links set superseded_at = now()
   where job_id = p_job_id and superseded_at is null;
  insert into public.quote_links (job_id, token, snapshot, amount, deposit, pay_to, expires_on, created_by)
  values (p_job_id, p_token, p_snapshot, p_amount, p_deposit, p_pay_to, p_expires_on, p_created_by)
  returning * into v_row;
  return v_row;
end;
$$;

-- Records an acceptance, or says why it can't be. Every check and the write
-- happen under one lock, so a quote can't be repriced or replaced mid-accept.
-- Keep the "changed" comparison in step with quoteMatchesJob() in
-- lib/onlineQuote.ts.
create or replace function public.accept_quote(p_token text, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  q public.quote_links;
  j public.jobs;
begin
  select * into q from public.quote_links where token = p_token;
  if not found then return jsonb_build_object('status', 'not_found'); end if;

  -- Same order as create_quote_link (job, then link), so the two can't deadlock.
  select * into j from public.jobs where id = q.job_id for update;
  select * into q from public.quote_links where token = p_token for update;

  if q.accepted_at is not null   then return jsonb_build_object('status', 'already_accepted', 'job_id', q.job_id); end if;
  if q.superseded_at is not null then return jsonb_build_object('status', 'changed'); end if;
  if coalesce(j.status, 'open') <> 'open' then return jsonb_build_object('status', 'closed'); end if;
  if q.expires_on < (now() at time zone 'Asia/Singapore')::date then return jsonb_build_object('status', 'expired'); end if;
  if round(coalesce(j.quoted_amount, 0)::numeric, 2) <> round((q.snapshot->>'quoted')::numeric, 2)
     or (case when coalesce(j.cv_redeemed, false) then round(coalesce(j.cv_amount, 0)::numeric, 2) else 0 end)
        <> round((q.snapshot->>'voucher')::numeric, 2)
     or coalesce(j.quotation_breakdown, '') <> coalesce(q.snapshot->>'breakdown', '')
     or coalesce(j.quotation_materials, '') <> coalesce(q.snapshot->>'materials', '')
     or coalesce(j.quotation_warranty, '')  <> coalesce(q.snapshot->>'warranty', '')
  then return jsonb_build_object('status', 'changed'); end if;

  update public.quote_links
     set accepted_at = now(), accepted_name = p_name
   where id = q.id;
  return jsonb_build_object('status', 'accepted', 'job_id', q.job_id);
end;
$$;

revoke execute on function public.create_quote_link(uuid, text, jsonb, numeric, numeric, text, date, uuid) from public, anon, authenticated;
revoke execute on function public.accept_quote(text, text) from public, anon, authenticated;
grant execute on function public.create_quote_link(uuid, text, jsonb, numeric, numeric, text, date, uuid) to service_role;
grant execute on function public.accept_quote(text, text) to service_role;
grant all on public.quote_links to service_role;

-- Four tables had policies written as "using (true)" with no role, which also
-- covers "anon": anyone holding the public API key (it ships in every page's
-- JavaScript) could read customers' names, phones and addresses, and change
-- them, without signing in. This limits the same policies to signed-in users.
--
-- Changes nothing for the app, old or new: it always reads these signed in,
-- and the booking API uses the service role. Safe to run at any time.

alter policy "Users can view customers"      on public.customers      to authenticated;
alter policy "Users can insert customers"    on public.customers      to authenticated;
alter policy "Users can update customers"    on public.customers      to authenticated;
alter policy "Users can view job materials"  on public.job_materials  to authenticated;
alter policy "Users can view logs"           on public.inventory_logs to authenticated;
alter policy "Users can insert logs"         on public.inventory_logs to authenticated;

-- Check: every policy still open to visitors who aren't signed in with an
-- unconditional rule. Should return no rows.
select tablename, policyname, cmd, roles
  from pg_policies
 where schemaname = 'public'
   and ('public' = any (roles) or 'anon' = any (roles))
   and (qual = 'true' or with_check = 'true');

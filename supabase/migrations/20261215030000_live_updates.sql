-- Live updates: let signed-in admins' browsers hear about job changes as they
-- happen. Only job_activity is published (one small row per change: which job,
-- who, what). Its existing row-level security still decides who receives it.
-- Safe to run more than once.

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'job_activity'
  ) then
    alter publication supabase_realtime add table public.job_activity;
  end if;
end;
$$;

-- Check: should return one row.
select pubname, tablename
  from pg_publication_tables
 where pubname = 'supabase_realtime' and tablename = 'job_activity';

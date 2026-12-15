-- Tidy existing AC brand spellings to one per brand (data only, safe to re-run).
--
-- New saves are already normalised in the app (lib/brands.ts); this fixes
-- what is stored. Same rules: case and extra spaces always; a typo only when
-- the value is a single word of 5+ letters within 2 edits of a known brand
-- ("Mitusbishi" -> "Mitsubishi"), so short names like "LG"/"GE" never change.
-- Keep this list in sync with AC_BRANDS in lib/brands.ts.

create extension if not exists fuzzystrmatch;

-- 1. PREVIEW — run this alone first to see every change it would make.
with brands(name) as (values ('Mitsubishi'), ('Daikin'), ('Panasonic'), ('LG'), ('Samsung'), ('Midea'), ('Fujitsu'), ('Toshiba'), ('Hitachi'), ('Gree'), ('Sharp'), ('York'), ('Carrier'), ('Starmex'), ('Haier'), ('Hisense'), ('Aux')),
cleaned as (
  select id, ac_brand, lower(btrim(regexp_replace(ac_brand, '\s+', ' ', 'g'))) as v
    from public.jobs
   where ac_brand is not null and btrim(ac_brand) <> ''
),
matched as (
  select c.id, c.ac_brand,
         (select b.name from brands b
           where c.v = lower(b.name)
              or c.v = lower(b.name) || ' electric'
              or (length(c.v) >= 5 and position(' ' in c.v) = 0 and length(b.name) >= 5
                  and levenshtein(c.v, lower(b.name)) <= 2)
           order by levenshtein(c.v, lower(b.name))
           limit 1) as fixed
    from cleaned c
)
select ac_brand as stored, fixed as becomes, count(*) as jobs
  from matched
 where fixed is not null and ac_brand is distinct from fixed
 group by ac_brand, fixed
 order by fixed, jobs desc;

-- 2. APPLY — the same match, written back.
with brands(name) as (values ('Mitsubishi'), ('Daikin'), ('Panasonic'), ('LG'), ('Samsung'), ('Midea'), ('Fujitsu'), ('Toshiba'), ('Hitachi'), ('Gree'), ('Sharp'), ('York'), ('Carrier'), ('Starmex'), ('Haier'), ('Hisense'), ('Aux')),
matched as (
  select j.id,
         (select b.name from brands b
           where lower(btrim(regexp_replace(j.ac_brand, '\s+', ' ', 'g'))) in (lower(b.name), lower(b.name) || ' electric')
              or (length(btrim(j.ac_brand)) >= 5 and position(' ' in btrim(j.ac_brand)) = 0 and length(b.name) >= 5
                  and levenshtein(lower(btrim(j.ac_brand)), lower(b.name)) <= 2)
           order by levenshtein(lower(btrim(j.ac_brand)), lower(b.name))
           limit 1) as fixed
    from public.jobs j
   where j.ac_brand is not null and btrim(j.ac_brand) <> ''
)
update public.jobs j
   set ac_brand = m.fixed
  from matched m
 where m.id = j.id
   and m.fixed is not null
   and j.ac_brand is distinct from m.fixed;

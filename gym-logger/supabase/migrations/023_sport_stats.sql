-- RepGrade 2.2: ballsport. Valgfri statistikk per kamp, f.eks. {"goals": 2, "assists": 1}.
-- Ball sports: optional stats per match, e.g. {"goals": 2, "assists": 1}. Safe to run more than once.
alter table public.sets add column if not exists stats jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'sets_stats_shape') then
    alter table public.sets add constraint sets_stats_shape
      check (stats is null or (jsonb_typeof(stats) = 'object' and pg_column_size(stats) <= 500));
  end if;
end $$;

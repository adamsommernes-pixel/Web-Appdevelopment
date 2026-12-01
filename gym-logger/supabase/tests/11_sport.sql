-- Sportsstatistikk (023_sport_stats.sql). Kjøres av scripts/test-db.sh. Alt rulles tilbake.
\set A '80000000-0000-0000-0000-000000000003'

begin;
insert into auth.users (id) values (:'A');
set role authenticated;
select set_config('request.jwt.claim.sub', :'A', false);
insert into public.sets (id, user_id, workout_exercise_id, workout_id, exercise_id, position, weight, reps, stats, updated_at)
  values ('s-1', :'A', 'we-1', 'w-1', 'ex-fotball', 0, 0, 90, '{"goals": 2, "assists": 1}', now());
select test.ok((select (stats->>'goals')::int = 2 from public.sets where id = 's-1'), 'kampen lagres med mål');
insert into public.sets (id, user_id, workout_exercise_id, workout_id, exercise_id, position, weight, reps, updated_at)
  values ('s-2', :'A', 'we-2', 'w-1', 'ex-benkpress', 0, 100, 5, now());
select test.ok((select stats is null from public.sets where id = 's-2'), 'sets uten statistikk (eldre app-versjoner) går fint');
do $$
begin
  begin
    update public.sets set stats = '[1, 2]' where id = 's-1';
    raise exception 'statistikk som ikke er et objekt ble godtatt';
  exception when check_violation then
    raise notice 'ok  statistikk må være et objekt';
  end;
  begin
    update public.sets set stats = jsonb_build_object('x', repeat('y', 600)) where id = 's-1';
    raise exception 'for stor statistikk ble godtatt';
  exception when check_violation then
    raise notice 'ok  for stor statistikk avvises';
  end;
end $$;
rollback;

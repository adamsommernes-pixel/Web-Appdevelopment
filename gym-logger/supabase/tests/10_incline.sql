-- Benkevinkel og rutinenotater (022_incline_routine_notes.sql). Kjøres av scripts/test-db.sh. Alt rulles tilbake.
\set A '80000000-0000-0000-0000-000000000002'

begin;
insert into auth.users (id) values (:'A');
set role authenticated;
select set_config('request.jwt.claim.sub', :'A', false);
insert into public.workout_exercises (id, user_id, workout_id, exercise_id, position, rest_seconds, incline, updated_at)
  values ('we-1', :'A', 'w-1', 'ex-skrabenk', 0, 90, 30, now());
select test.ok((select incline = 30 from public.workout_exercises where id = 'we-1'), 'øvelsen lagres med vinkel');
insert into public.workout_exercises (id, user_id, workout_id, exercise_id, position, rest_seconds, updated_at)
  values ('we-2', :'A', 'w-1', 'ex-benkpress', 1, 90, now());
select test.ok((select incline is null from public.workout_exercises where id = 'we-2'), 'øvelser uten vinkel (eldre app-versjoner) går fint');
insert into public.routine_exercises (id, user_id, routine_id, exercise_id, position, target_sets, target_reps, rest_seconds, notes, updated_at)
  values ('re-1', :'A', 'r-1', 'ex-skrabenk', 0, 3, 10, 90, '8–12 reps', now());
select test.ok((select notes = '8–12 reps' from public.routine_exercises where id = 're-1'), 'rutineøvelsen lagres med notat');
do $$
begin
  begin
    update public.workout_exercises set incline = 120 where id = 'we-1';
    raise exception 'vinkel over 90 ble godtatt';
  exception when check_violation then
    raise notice 'ok  vinkel over 90 grader avvises';
  end;
  begin
    update public.routine_exercises set notes = repeat('x', 201) where id = 're-1';
    raise exception 'for langt notat ble godtatt';
  exception when check_violation then
    raise notice 'ok  notat over 200 tegn avvises';
  end;
end $$;
rollback;

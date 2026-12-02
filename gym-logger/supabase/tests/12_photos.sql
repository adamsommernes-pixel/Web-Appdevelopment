-- Forsidebilder (024_workout_photos.sql). Kjøres av scripts/test-db.sh. Alt rulles tilbake.
--   A  eier, åpen konto       F  følger A (godtatt)       S  fremmed, privat       P  privat eier
\set A '12000000-0000-0000-0000-00000000000a'
\set F '12000000-0000-0000-0000-00000000000f'
\set S '12000000-0000-0000-0000-000000000005'
\set P '12000000-0000-0000-0000-000000000009'

begin;
insert into auth.users (id) select unnest(array[:'A', :'F', :'S', :'P']::uuid[]);
insert into public.profiles (id, user_id, updated_at, social) select u::text, u, now(), 1 from unnest(array[:'A', :'F', :'S', :'P']::uuid[]) u;
set role authenticated;
create or replace function pg_temp.as_user(u uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', u::text, false) $$;

select pg_temp.as_user(:'A');
insert into public.social_profiles (user_id, handle, display_name, visibility, is_16_plus) values (:'A', 'eier_a', 'Eier', 3, true);
insert into public.activities (user_id, id, name, started_at, ended_at, data) values (:'A', 'w-1', 'Push', now(), now(), '{}');
insert into storage.objects (bucket_id, name) values ('workout-photos', :'A' || '/w-1.jpg');
insert into storage.objects (bucket_id, name) values ('workout-photos', :'A' || '/w-2.jpg');
select test.ok(test.n('select 1 from storage.objects') = 2, 'eieren ser egne bilder, også før økta er delt');
select test.fails(format($q$insert into storage.objects (bucket_id, name) values ('workout-photos', %L)$q$, :'F' || '/w-1.jpg'),
  'kan ikke laste opp i en annens mappe', 'row-level security');
select test.fails(format($q$insert into storage.objects (bucket_id, name) values ('workout-photos', %L)$q$, :'A' || '/a/b.jpg'),
  'ingen undermapper', 'row-level security');
select test.fails(format($q$insert into storage.objects (bucket_id, name) values ('workout-photos', %L)$q$, :'A' || '/w-3.png'),
  'bare .jpg', 'row-level security');

select pg_temp.as_user(:'P');
insert into public.social_profiles (user_id, handle, display_name, visibility) values (:'P', 'privat_p', 'Privat', 1);
insert into public.activities (user_id, id, name, started_at, ended_at, data) values (:'P', 'w-9', 'Bein', now(), now(), '{}');
insert into storage.objects (bucket_id, name) values ('workout-photos', :'P' || '/w-9.jpg');

select pg_temp.as_user(:'F');
insert into public.social_profiles (user_id, handle, display_name, visibility) values (:'F', 'folger_f', 'Følger', 1);
select test.ok(test.n('select 1 from storage.objects where name like ''%/w-1.jpg''') = 1, 'andre ser bildet til en delt økt på en åpen konto');
select test.ok(test.n('select 1 from storage.objects where name like ''%/w-2.jpg''') = 0, 'men ikke bildet til en økt som ikke er delt');
select test.ok(test.n('select 1 from storage.objects where name like ''%/w-9.jpg''') = 0, 'og ikke bilder fra en privat konto de ikke følger');
delete from storage.objects where name = :'A' || '/w-1.jpg';
select public.follow_user(:'P');
select pg_temp.as_user(:'P');
select public.accept_follower(:'F');
select pg_temp.as_user(:'F');
select test.ok(test.n('select 1 from storage.objects where name like ''%/w-9.jpg''') = 1, 'godtatt følger ser bildet fra den private kontoen');

select pg_temp.as_user(:'A');
select test.ok(test.n('select 1 from storage.objects') = 2, 'andre kan ikke slette bildene dine');
delete from public.activities where id = 'w-1';
select pg_temp.as_user(:'S');
insert into public.social_profiles (user_id, handle, display_name, visibility) values (:'S', 'fremmed_s', 'Fremmed', 1);
select test.ok(test.n('select 1 from storage.objects where name like ''%/w-1.jpg''') = 0, 'fjernes økta fra feeden, ser ingen andre bildet');
rollback;

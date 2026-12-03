-- Utestengt fra Sosialt (027_social_bans.sql). Kjøres av scripts/test-db.sh. Alt rulles tilbake.
\set A '90000000-0000-0000-0000-00000000000a'
\set B '90000000-0000-0000-0000-00000000000b'

begin;
insert into auth.users (id) values (:'A'), (:'B');
insert into public.profiles (id, user_id, updated_at, social) values (:'A', :'A', now(), 1), (:'B', :'B', now(), 1);
set role authenticated;
create or replace function pg_temp.as_user(u uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', u::text, false) $$;

-- Begge har åpne profiler og hver sin økt, før utestengingen.
select pg_temp.as_user(:'A');
insert into public.social_profiles (user_id, handle, display_name, visibility, is_16_plus) values (:'A', 'banna', 'Banna', 3, true);
insert into public.activities (user_id, id, name, started_at, ended_at, data) values (:'A', 'wa', 'Push', now() - interval '2 hours', now() - interval '1 hour', '{}');
select pg_temp.as_user(:'B');
insert into public.social_profiles (user_id, handle, display_name, visibility, is_16_plus) values (:'B', 'bob_ok', 'Bob', 3, true);
insert into public.activities (user_id, id, name, started_at, ended_at, data) values (:'B', 'wb', 'Pull', now() - interval '2 hours', now() - interval '1 hour', '{}');
select test.ok(test.n(format('select 1 from public.activities where user_id = %L', :'A')) = 1, 'før utestenging: B ser As økt');

-- Administrator utestenger A i 7 dager. Appen kan ikke gjøre dette selv.
select test.fails(format($q$insert into public.social_bans (user_id, reason) values (%L, 'selv')$q$, :'B'), 'appen kan ikke utestenge noen', 'permission denied');
reset role;
insert into public.social_bans (user_id, reason, until) values (:'A', 'Trakassering', now() + interval '7 days');
set role authenticated;

select pg_temp.as_user(:'A');
select test.ok((select reason = 'Trakassering' from public.social_bans where user_id = :'A'), 'A ser sin egen utestenging og grunnen');
select test.fails(format($q$insert into public.activities (user_id, id, started_at, ended_at, data) values (%L, 'wa2', now(), now(), '{}')$q$, :'A'), 'utestengt kan ikke publisere', 'social_banned');
select test.fails(format($q$insert into public.reactions (activity_owner, activity_id, user_id, emoji) values (%L, 'wb', %L, '🔥')$q$, :'B', :'A'), 'utestengt kan ikke reagere', 'social_banned|row-level security');
select test.fails(format($q$select public.follow_user(%L)$q$, :'B'), 'utestengt kan ikke følge', 'social_banned|fant ikke brukeren');
select test.fails($q$update public.social_profiles set display_name = 'Nytt navn' where user_id = auth.uid()$q$, 'utestengt kan ikke endre profilen', 'social_banned');
select test.ok(test.n(format('select 1 from public.activities where user_id = %L', :'B')) = 0, 'utestengt ser ingen andre');
select test.ok(test.n(format('select 1 from public.activities where user_id = %L', :'A')) = 1, 'men ser sine egne økter');
delete from public.activities where user_id = :'A' and id = 'wa';
select test.ok(test.n(format('select 1 from public.activities where user_id = %L', :'A')) = 0, 'og kan slette dem');
select test.ok(test.n(format('select 1 from public.social_bans where user_id = %L', :'B')) = 0, 'ser ikke andres utestenging');

-- Treningen synker fortsatt: profilen (og «active» via sync_social_active) kan endres.
update public.profiles set social = 0, updated_at = now() where user_id = :'A';
select test.ok((select not active from public.social_profiles where user_id = :'A'), 'treningsprofilen synker og «active» følger med');

select pg_temp.as_user(:'B');
select test.ok(public.is_blocked(:'B', :'A'), 'utestengt regnes som blokkert');
select test.ok(not public.is_blocked(:'B', :'B'), 'ingen er blokkert av seg selv');

-- Utløpt utestenging: alt virker igjen.
reset role;
update public.social_bans set until = now() - interval '1 minute' where user_id = :'A';
set role authenticated;
select pg_temp.as_user(:'A');
update public.profiles set social = 1, updated_at = now() where user_id = :'A';
insert into public.activities (user_id, id, name, started_at, ended_at, data) values (:'A', 'wa3', 'Legs', now() - interval '1 hour', now(), '{}');
select test.ok(test.n(format('select 1 from public.activities where user_id = %L and id = %L', :'A', 'wa3')) = 1, 'etter utløpt utestenging kan A publisere igjen');
rollback;

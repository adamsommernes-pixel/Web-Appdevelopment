-- Skrivetilgang for KI-assistenter (026_ai_settings.sql). Kjøres av scripts/test-db.sh. Alt rulles tilbake.
\set A '80000000-0000-0000-0000-000000000004'
\set B '80000000-0000-0000-0000-000000000005'

begin;
insert into auth.users (id) values (:'A'), (:'B');
set role authenticated;
-- Appen (vanlig innlogging, uten client_id) slår det på.
select set_config('request.jwt.claim.sub', :'A', false);
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
insert into public.ai_settings (user_id, can_write) values (:'A', true);
select test.ok((select can_write from public.ai_settings where user_id = :'A'), 'appen kan slå på skrivetilgang');
-- En annen bruker ser ikke valget.
select set_config('request.jwt.claim.sub', :'B', false);
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select test.ok((select count(*) = 0 from public.ai_settings where user_id = :'A'), 'andre ser ikke valget ditt');
-- En nøkkel gitt til en KI-assistent (har client_id) kan lese, men ikke endre.
select set_config('request.jwt.claim.sub', :'A', false);
select set_config('request.jwt.claims', json_build_object('sub', :'A', 'client_id', 'claude')::text, false);
select test.ok((select can_write from public.ai_settings where user_id = :'A'), 'assistentens nøkkel kan lese valget');
update public.ai_settings set can_write = false where user_id = :'A';
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.ok((select can_write from public.ai_settings where user_id = :'A'), 'assistentens nøkkel kunne ikke endre valget');
rollback;

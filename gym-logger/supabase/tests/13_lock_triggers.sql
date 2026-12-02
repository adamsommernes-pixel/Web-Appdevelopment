-- Låste triggerfunksjoner (025_lock_trigger_functions.sql). Kjøres av scripts/test-db.sh. Alt rulles tilbake.
begin;
select test.ok(not has_function_privilege('anon', 'public.reaction_notify()', 'execute'), 'anon kan ikke kalle reaction_notify');
select test.ok(not has_function_privilege('authenticated', 'public.sync_social_active()', 'execute'), 'innloggede kan ikke kalle sync_social_active direkte');
select test.ok(not has_function_privilege('anon', 'public.social_profile_rules()', 'execute'), 'anon kan ikke kalle social_profile_rules');
select test.ok(has_function_privilege('anon', 'public.log_client_error(text, text, text, text, text, text)', 'execute'), 'feilrapporter før innlogging virker fortsatt');
select test.ok(
  (select bool_and(array_to_string(proconfig, ',') like 'search_path=%') from pg_proc
   where pronamespace = 'public'::regnamespace and proname in ('touch_server_updated_at', 'touch_updated_at', 'clamp_updated_at')),
  'tidsstempel-funksjonene har fast search_path');
rollback;

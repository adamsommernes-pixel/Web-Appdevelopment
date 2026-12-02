-- Sikkerhet: triggerfunksjoner skal bare kjøres av triggerne, ikke kalles direkte via API-et (/rest/v1/rpc/...).
-- Postgres sjekker ikke EXECUTE når en trigger fyrer, så triggerne virker som før.
-- Tidsstempel-funksjonene får fast search_path (de bruker bare now() og clock_timestamp()).
-- log_client_error er med vilje åpen for anon (feilrapporter før innlogging, se 016). Trygt å kjøre flere ganger.
-- Security: trigger functions can no longer be called directly through the API; triggers still fire.

revoke all on function public.reaction_notify() from public, anon, authenticated;
revoke all on function public.social_profile_opened() from public, anon, authenticated;
revoke all on function public.social_profile_rules() from public, anon, authenticated;
revoke all on function public.sync_social_active() from public, anon, authenticated;

alter function public.touch_server_updated_at() set search_path = '';
alter function public.touch_updated_at() set search_path = '';
alter function public.clamp_updated_at() set search_path = '';

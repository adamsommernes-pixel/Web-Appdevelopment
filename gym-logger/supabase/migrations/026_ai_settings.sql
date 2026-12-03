-- RepGrade 2.5: brukeren bestemmer om Claude og ChatGPT kan legge til og endre økter og rutiner.
-- Av som standard. MCP-funksjonen (supabase/functions/mcp) leser can_write før hver endring.
-- Bare appen kan endre valget: en nøkkel som er gitt til en KI-assistent (OAuth, har «client_id») nektes,
-- så assistenten aldri kan gi seg selv skrivetilgang. Trygt å kjøre flere ganger.
-- Whether Claude/ChatGPT may add and change workouts and routines. Off by default; only the app can change it.

create table if not exists public.ai_settings (
  user_id uuid primary key references auth.users on delete cascade,
  can_write boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.ai_settings enable row level security;
drop policy if exists "own row: read" on public.ai_settings;
create policy "own row: read" on public.ai_settings for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "own row: change from the app" on public.ai_settings;
create policy "own row: change from the app" on public.ai_settings for all to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt()) ->> 'client_id' is null)
  with check (user_id = (select auth.uid()) and (select auth.jwt()) ->> 'client_id' is null);

grant select, insert, update on public.ai_settings to authenticated;
revoke all on public.ai_settings from anon;

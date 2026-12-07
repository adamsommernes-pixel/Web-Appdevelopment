-- RepGrade: hele databaseoppsettet i én fil.
-- Lim inn i Supabase → SQL Editor → New query → Run. Trygt å kjøre flere ganger.
-- Generert fra supabase/migrations/ med `node scripts/make-setup-sql.mjs`. Ikke rediger for hånd.

-- ============================================================
-- 001_init.sql
-- ============================================================

-- Gym Logger: tabeller for synk. Kjør i Supabase → SQL Editor.
-- Hver bruker ser og endrer bare egne rader (Row Level Security).
-- Ingen fremmednøkler: appen er offline-først, og rader kan komme i vilkårlig rekkefølge.

create table if not exists public.exercises (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  name text not null,
  muscle_group text not null,
  equipment text not null,
  custom smallint not null default 1,
  updated_at timestamptz not null,
  deleted smallint not null default 0,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table if not exists public.routines (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  name text not null,
  notes text not null default '',
  updated_at timestamptz not null,
  deleted smallint not null default 0,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table if not exists public.routine_exercises (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  routine_id text not null,
  exercise_id text not null,
  position integer not null,
  target_sets integer not null,
  target_reps integer not null,
  rest_seconds integer not null,
  updated_at timestamptz not null,
  deleted smallint not null default 0,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table if not exists public.workouts (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  routine_id text,
  name text not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  notes text not null default '',
  updated_at timestamptz not null,
  deleted smallint not null default 0,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table if not exists public.workout_exercises (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  workout_id text not null,
  exercise_id text not null,
  position integer not null,
  rest_seconds integer not null,
  updated_at timestamptz not null,
  deleted smallint not null default 0,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table if not exists public.sets (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  workout_exercise_id text not null,
  workout_id text not null,
  exercise_id text not null,
  position integer not null,
  weight numeric not null,
  reps integer not null,
  is_warmup smallint not null default 0,
  completed_at timestamptz,
  updated_at timestamptz not null,
  deleted smallint not null default 0,
  server_updated_at timestamptz not null default clock_timestamp()
);

-- Serveren stempler hver endring, så andre enheter kan hente «alt siden sist».
create or replace function public.touch_server_updated_at()
returns trigger language plpgsql as $$
begin
  new.server_updated_at := clock_timestamp();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['exercises','routines','routine_exercises','workouts','workout_exercises','sets'] loop
    execute format('drop trigger if exists touch_%1$s on public.%1$I', t);
    execute format('create trigger touch_%1$s before insert or update on public.%1$I
                    for each row execute function public.touch_server_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated
                    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create index if not exists %1$s_pull_idx on public.%1$I (user_id, server_updated_at, id)', t);
  end loop;
end $$;

-- ============================================================
-- 002_profiles.sql
-- ============================================================

-- Gym Logger v2: profiler, kroppsvekt, set-typer, notater og sletting av konto.
-- Kjør i Supabase → SQL Editor etter 001_init.sql.

create table if not exists public.profiles (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  name text not null default '',
  color text not null default '#2bd66b',
  goal text not null default 'hypertrophy',
  weekly_target integer not null default 3,
  experience text not null default 'beginner',
  bodyweight_kg numeric,
  height_cm numeric,
  birth_year integer,
  created_at timestamptz not null default now(),
  onboarded_at timestamptz,
  updated_at timestamptz not null,
  deleted smallint not null default 0,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table if not exists public.bodyweights (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  date timestamptz not null,
  weight_kg numeric not null,
  updated_at timestamptz not null,
  deleted smallint not null default 0,
  server_updated_at timestamptz not null default clock_timestamp()
);

-- Set-type erstatter is_warmup.
alter table public.sets add column if not exists set_type text not null default 'normal';
-- Bare hvis den gamle kolonnen fortsatt finnes, så filen kan kjøres flere ganger.
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'sets' and column_name = 'is_warmup') then
    update public.sets set set_type = 'warmup' where is_warmup = 1 and set_type = 'normal';
    alter table public.sets drop column is_warmup;
  end if;
end $$;

alter table public.workout_exercises add column if not exists notes text not null default '';

do $$
declare t text;
begin
  foreach t in array array['profiles','bodyweights'] loop
    execute format('drop trigger if exists touch_%1$s on public.%1$I', t);
    execute format('create trigger touch_%1$s before insert or update on public.%1$I
                    for each row execute function public.touch_server_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated
                    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create index if not exists %1$s_pull_idx on public.%1$I (user_id, server_updated_at, id)', t);
  end loop;
end $$;

-- Lar en innlogget bruker slette sin egen konto. Alle rader slettes via «on delete cascade».
create or replace function public.delete_user()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = auth.uid();
$$;

revoke all on function public.delete_user() from public, anon;
grant execute on function public.delete_user() to authenticated;

-- ============================================================
-- 003_qol.sql
-- ============================================================

-- Gym Logger v3: mål-reps fra rutinen lagres på øvelsen i økta (brukes til progresjonsforslag).
-- Kjør i Supabase → SQL Editor etter 002_profiles.sql.

alter table public.workout_exercises add column if not exists target_reps integer;

-- ============================================================
-- 004_kinds.sql
-- ============================================================

-- Gym Logger v4: øvelsestyper (vekt, kroppsvekt, tid, kondisjon) og distanse for kondisjon.
-- Kjør i Supabase → SQL Editor etter 003_qol.sql.

alter table public.exercises add column if not exists kind text not null default 'weight';
alter table public.sets add column if not exists distance_km numeric;

-- ============================================================
-- 005_sex.sql
-- ============================================================

-- Gym Logger v6: valgfritt kjønn i profilen, brukt til standardene for styrkenivå.
alter table public.profiles add column if not exists sex text check (sex in ('male', 'female'));

-- ============================================================
-- 006_consent.sql
-- ============================================================

-- Repgrade v7: samtykke til kroppsdata i skyen (GDPR art. 9).
-- Uten samtykke sender appen ikke kroppsvekt-loggen, og profilens kroppsvekt, høyde,
-- fødselsår og kjønn sendes som tomme. Når samtykket trekkes, sletter appen kroppsvekt-loggen her.
alter table public.profiles add column if not exists health_consent_at timestamptz;

-- ============================================================
-- 007_grants.sql
-- ============================================================

-- Repgrade: gi innloggede brukere tilgang til tabellene (nyere Supabase-prosjekter gjør ikke dette automatisk).
-- Row Level Security sørger fortsatt for at hver bruker bare ser og endrer egne rader.
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.exercises, public.routines, public.routine_exercises, public.workouts,
  public.workout_exercises, public.sets, public.profiles, public.bodyweights
  to authenticated;
revoke all on
  public.exercises, public.routines, public.routine_exercises, public.workouts,
  public.workout_exercises, public.sets, public.profiles, public.bodyweights
  from anon;

-- ============================================================
-- 008_routine_source.sql
-- ============================================================

-- Repgrade: hvilket program en rutine kom fra («program:<id>»). null = brukerens egen rutine.
-- Brukes for å erstatte gamle startrutiner trygt når man bytter program.
alter table public.routines add column if not exists source text;

-- ============================================================
-- 009_routine_position.sql
-- ============================================================

-- Repgrade: rekkefølgen på rutinene. Den neste i rekkefølgen etter forrige økt står for tur.
alter table public.routines add column if not exists position integer;

-- ============================================================
-- 010_push.sql
-- ============================================================

-- Repgrade v1.1: varsel når pausen er over, også med låst telefon (web push).
-- Appen lagrer telefonens push-abonnement og når pausen slutter. En jobb i databasen (pg_cron)
-- sjekker hvert 5. sekund og kaller Edge-funksjonen «rest-alarms», som sender varselet.
-- Før denne kjøres: lag hemmeligheten «rest_alarm_secret» og sett prosjekt-adressen (se README).

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "egne push-abonnement" on public.push_subscriptions;
create policy "egne push-abonnement" on public.push_subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Én alarm per bruker: en ny pause erstatter den forrige.
create table if not exists public.rest_alarms (
  user_id uuid primary key references auth.users(id) on delete cascade,
  send_at timestamptz not null,
  title text not null,
  body text not null default ''
);
alter table public.rest_alarms enable row level security;
drop policy if exists "egne pausealarmer" on public.rest_alarms;
create policy "egne pausealarmer" on public.rest_alarms
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists rest_alarms_send_at on public.rest_alarms (send_at);

grant select, insert, update, delete on public.push_subscriptions, public.rest_alarms to authenticated;
-- Edge-funksjonen bruker service_role og må kunne lese og slette alarmer og abonnement.
grant select, insert, update, delete on public.push_subscriptions, public.rest_alarms to service_role;

-- Jobben: kall funksjonen bare når en alarm er forfalt (billig når ingen trener).
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('rest-alarms') where exists (select 1 from cron.job where jobname = 'rest-alarms');
select cron.schedule(
  'rest-alarms',
  '5 seconds',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'rest_alarm_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'rest_alarm_secret')
    ),
    body := '{}'::jsonb
  )
  where exists (select 1 from public.rest_alarms where send_at <= now());
  $$
);

-- ============================================================
-- 011_push_device.sql
-- ============================================================

-- RepGrade 1.2: pausevarselet sendes bare til enheten som startet pausen (ikke alle brukerens enheter).
alter table public.rest_alarms add column if not exists endpoint text;

-- ============================================================
-- 012_social.sql
-- ============================================================

-- RepGrade 1.3: Sosialt. Følgere, aktivitet (hele økta), reaksjoner, ledertavler, oppdag,
-- utfordringer, blokkering, rapportering og varsler i appen.
--
-- Prinsipp: venner leser ALDRI de private treningstabellene (sets, workouts, …). Appen legger en
-- kopi av økta i «activities» når brukeren har sosial konto. Alle regler for hvem som ser hva går
-- gjennom én funksjon, can_see(). Følging, blokkering og utfordringer endres bare via funksjonene
-- nederst (security definer), aldri direkte i tabellene, så reglene ikke kan omgås.
--
-- Synlighet (social_profiles.visibility):
--   1 Privat:      bare følgere du har godtatt ser deg. Ikke på ledertavler. Finnes bare med eksakt @brukernavn.
--   2 Ledertavler: som 1, men navnet ditt vises på ledertavler (og du får se dem).
--   3 Åpen:        alle innloggede ser deg, du vises i Oppdag, og følging skjer uten forespørsel.
-- Under 16 år: bare Privat (sjekk-regel på tabellen).
-- Treningskonto (profiles.social = 0): den sosiale profilen er skjult (active = false), ikke slettet.
--
-- Trygt å kjøre flere ganger.

-- ---------- Kontotype på profilen (synkes med resten av profilen) ----------
alter table public.profiles add column if not exists social smallint not null default 0;

-- ---------- Tabeller ----------

create table if not exists public.social_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  -- Små bokstaver, tall, _ og punktum. 3–20 tegn. Unik.
  handle text not null unique check (handle ~ '^[a-z0-9_.]{3,20}$'),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  color text not null default '#34c56a' check (color ~ '^#[0-9a-fA-F]{6}$'),
  visibility smallint not null default 1 check (visibility in (1, 2, 3)),
  -- Brukeren har bekreftet at de er 16 år eller eldre.
  is_16_plus boolean not null default false,
  -- false = treningskonto: skjult for alle andre, men ikke slettet.
  active boolean not null default true,
  -- Styrkenivå regnet ut på telefonen (kroppsvekten forlater aldri telefonen uten samtykke).
  tier_index smallint check (tier_index between 0 and 9),
  score numeric check (score >= 0 and score <= 100),
  -- { "ex-benkpress": 52.3, … } poeng per løft som teller, til ledertavler per løft.
  lift_scores jsonb not null default '{}'::jsonb check (jsonb_typeof(lift_scores) = 'object'),
  -- Økter fra og med dette tidspunktet deles (valgt ved oppstart: siste 7 dager eller fra nå).
  share_from timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint under_16_private check (visibility = 1 or is_16_plus)
);

-- Kolonner lagt til etter første versjon (tabellen finnes kanskje allerede).
alter table public.social_profiles add column if not exists share_from timestamptz;

create table if not exists public.follows (
  follower uuid not null references auth.users(id) on delete cascade,
  followee uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (follower, followee),
  check (follower <> followee)
);
create index if not exists follows_followee_idx on public.follows (followee, status);

create table if not exists public.blocks (
  blocker uuid not null references auth.users(id) on delete cascade,
  blocked uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index if not exists blocks_blocked_idx on public.blocks (blocked);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null references auth.users(id) on delete cascade,
  target uuid not null references auth.users(id) on delete cascade,
  activity_id text,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now()
);

-- Én rad per publisert økt. id = øktas id i appen, så samme økt kan publiseres på nytt uten duplikat.
create table if not exists public.activities (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 64),
  name text not null default '' check (char_length(name) <= 120),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  -- Hele økta: øvelser med alle sets, rekorder, muskler, volum, beste 1RM per løft og nivå etter økta.
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 200000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  check (ended_at >= started_at)
);
create index if not exists activities_feed_idx on public.activities (user_id, started_at desc);
create index if not exists activities_time_idx on public.activities (started_at desc);

create table if not exists public.reactions (
  activity_owner uuid not null,
  activity_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('💪', '🔥', '👏', '🏆')),
  created_at timestamptz not null default now(),
  primary key (activity_owner, activity_id, user_id),
  foreign key (activity_owner, activity_id) references public.activities(user_id, id) on delete cascade
);

create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  creator uuid not null references auth.users(id) on delete cascade,
  -- workouts: flest økter · volume: mest volum (kg) · weekly: flest uker med minst `target` økter
  -- lift: størst økning i beregnet 1RM på `exercise_id` fra før start til slutt
  -- goal: først til `target` kg i beregnet 1RM på `exercise_id` (de andre rangeres etter beste)
  -- (gyldige typer og regler for felt: se navngitte regler under tabellen)
  kind text not null,
  exercise_id text,
  target numeric,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now()
);
-- Reglene har faste navn, så de kan endres når nye typer kommer (tabellen kan finnes fra før).
-- challenges_check/_check1/_check2 er navnene fra første versjon (uten navn); de fjernes.
alter table public.challenges drop constraint if exists challenges_check;
alter table public.challenges drop constraint if exists challenges_check1;
alter table public.challenges drop constraint if exists challenges_check2;
alter table public.challenges drop constraint if exists challenges_kind_check;
alter table public.challenges drop constraint if exists challenges_period;
alter table public.challenges drop constraint if exists challenges_lift_exercise;
alter table public.challenges drop constraint if exists challenges_weekly_target;
alter table public.challenges drop constraint if exists challenges_goal_target;
alter table public.challenges add constraint challenges_kind_check check (kind in ('workouts', 'volume', 'weekly', 'lift', 'goal'));
alter table public.challenges add constraint challenges_period check (ends_at > starts_at and ends_at <= starts_at + interval '366 days');
alter table public.challenges add constraint challenges_lift_exercise check (kind not in ('lift', 'goal') or exercise_id is not null);
alter table public.challenges add constraint challenges_weekly_target check (kind <> 'weekly' or (target is not null and target between 1 and 14));
alter table public.challenges add constraint challenges_goal_target check (kind <> 'goal' or (target is not null and target > 0 and target <= 1000));

create table if not exists public.challenge_members (
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('invited', 'joined', 'declined')),
  invited_at timestamptz not null default now(),
  joined_at timestamptz,
  primary key (challenge_id, user_id)
);
create index if not exists challenge_members_user_idx on public.challenge_members (user_id);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  actor uuid references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('follow_request', 'follow_accepted', 'new_follower', 'reaction', 'challenge_invite', 'challenge_joined', 'badge'));

-- Merker: delt ut av databasen (aldri av appen) til vinnere av utfordringer og til #1 på
-- månedens ledertavler innenfor hvert styrkenivå. `ref` gjør at samme merke aldri gis to ganger.
create table if not exists public.badges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('challenge', 'board')),
  ref text not null,
  -- challenge: utfordringens navn og type. board: tavla ('level', 'gain', 'workouts'), nivået og måneden.
  title text,
  board text check (board in ('level', 'gain', 'workouts')),
  tier_index smallint check (tier_index between 0 and 9),
  period date,
  awarded_at timestamptz not null default now(),
  unique (user_id, ref)
);
create index if not exists badges_user_idx on public.badges (user_id, awarded_at desc);

-- ---------- Hjelpefunksjoner ----------

/* Er navnet lov? null = ok, 'reserved' = brukernavnet er reservert, 'banned' = støtende ord.
   Samme lister som i src/social/names.ts (testes i begge). Ordene sjekkes som del av teksten, så listen
   holdes til ord som ikke finnes inni vanlige navn («fittest», «Nazira» og «pikkolo» skal være lov). */
create or replace function public.name_problem(h text, n text)
returns text language sql immutable set search_path = '' as $$
  select case
    when lower(coalesce(h, '')) like 'repgrade%' or lower(coalesce(h, '')) = any (array[
      'admin', 'administrator', 'support', 'moderator', 'mod', 'staff', 'official', 'help', 'system',
      'root', 'null', 'undefined', 'anonymous', 'me', 'settings', 'privacy', 'api'
    ]) then 'reserved'
    when exists (
      select 1 from unnest(array[
        'nigger', 'nigga', 'faggot', 'retard', 'hitler', 'fuck', 'cunt', 'whore', 'neger', 'hestkuk'
      ]) w
      where lower(coalesce(h, '')) like '%' || w || '%' or lower(coalesce(n, '')) like '%' || w || '%'
    ) then 'banned'
  end;
$$;

create or replace function public.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;

/* Har brukeren en aktiv sosial profil? (Egen funksjon, så reglene på social_profiles ikke peker på seg selv.) */
create or replace function public.has_social(u uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_profiles where user_id = u and active);
$$;

/* Kan `viewer` se profilen og øktene til `owner`? Den ene regelen alt annet bygger på. */
create or replace function public.can_see(viewer uuid, owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select viewer = owner or (
    viewer is not null
    and exists (select 1 from public.social_profiles p where p.user_id = viewer and p.active)
    and exists (
      select 1 from public.social_profiles p
      where p.user_id = owner and p.active
        and (p.visibility = 3 or exists (
          select 1 from public.follows f where f.follower = viewer and f.followee = owner and f.status = 'accepted'))
    )
    and not public.is_blocked(viewer, owner)
  );
$$;

/* Følger de hverandre (begge veier, godtatt)? */
create or replace function public.mutual(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.follows where follower = a and followee = b and status = 'accepted')
     and exists (select 1 from public.follows where follower = b and followee = a and status = 'accepted');
$$;

/* Kan `a` utfordre `b`? Gjensidige følgere, eller `b` har åpen konto. Ingen blokkering, begge aktive. */
create or replace function public.can_challenge(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select a <> b
    and exists (select 1 from public.social_profiles where user_id = a and active)
    and exists (select 1 from public.social_profiles where user_id = b and active)
    and not public.is_blocked(a, b)
    and (public.mutual(a, b) or exists (select 1 from public.social_profiles where user_id = b and visibility = 3));
$$;

create or replace function public.notify(target uuid, k text, from_user uuid, extra jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, actor, payload)
  select target, k, from_user, extra where from_user is null or target <> from_user;
$$;

-- ---------- Triggere ----------

-- Kontotypen i profilen styrer om den sosiale profilen er synlig (bytte til trening = skjult).
-- active kan bare endres herfra (social_profile_rules stopper alle andre endringer av den).
create or replace function public.sync_social_active()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('repgrade.allow_active', 'on', true);
  update public.social_profiles set active = (new.social = 1)
  where user_id = new.user_id and active is distinct from (new.social = 1);
  perform set_config('repgrade.allow_active', 'off', true);
  return new;
end $$;
drop trigger if exists profiles_social_active on public.profiles;
create trigger profiles_social_active after insert or update of social on public.profiles
  for each row execute function public.sync_social_active();

-- Sosial profil: ny rad følger kontotypen; bytte til Åpen godtar alle ventende forespørsler.
create or replace function public.social_profile_rules()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.name_problem(new.handle, new.display_name) is not null then
    raise exception 'navnet er ikke tillatt (%)', public.name_problem(new.handle, new.display_name);
  end if;
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.active := coalesce((select pr.social = 1 from public.profiles pr where pr.user_id = new.user_id order by pr.updated_at desc limit 1), true);
    new.created_at := now();
  else
    -- active styres bare av kontotypen (sync_social_active), ikke av appen direkte.
    if current_setting('repgrade.allow_active', true) is distinct from 'on' and new.active is distinct from old.active then
      new.active := old.active;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists social_profile_rules on public.social_profiles;
create trigger social_profile_rules before insert or update on public.social_profiles
  for each row execute function public.social_profile_rules();

create or replace function public.social_profile_opened()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.visibility = 3 and (tg_op = 'INSERT' or old.visibility <> 3) then
    with accepted as (
      update public.follows set status = 'accepted', accepted_at = now()
      where followee = new.user_id and status = 'pending'
      returning follower
    )
    insert into public.notifications (user_id, kind, actor) select follower, 'follow_accepted', new.user_id from accepted;
  end if;
  return new;
end $$;
drop trigger if exists social_profile_opened on public.social_profiles;
create trigger social_profile_opened after insert or update of visibility on public.social_profiles
  for each row execute function public.social_profile_opened();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists activities_touch on public.activities;
create trigger activities_touch before update on public.activities for each row execute function public.touch_updated_at();

-- ---------- Row Level Security ----------

alter table public.social_profiles enable row level security;
alter table public.follows enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.activities enable row level security;
alter table public.reactions enable row level security;
alter table public.challenges enable row level security;
alter table public.challenge_members enable row level security;
alter table public.notifications enable row level security;

-- Sosial profil: egen alltid; andres bare når du kan se dem, eller de står på ledertavler (nivå 2+).
drop policy if exists "se profiler" on public.social_profiles;
create policy "se profiler" on public.social_profiles for select to authenticated
  using (user_id = (select auth.uid()) or public.can_see((select auth.uid()), user_id)
         or (active and visibility >= 2 and not public.is_blocked((select auth.uid()), user_id)
             and public.has_social((select auth.uid()))));
drop policy if exists "lag egen profil" on public.social_profiles;
create policy "lag egen profil" on public.social_profiles for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "endre egen profil" on public.social_profiles;
create policy "endre egen profil" on public.social_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "slett egen profil" on public.social_profiles;
create policy "slett egen profil" on public.social_profiles for delete to authenticated
  using (user_id = (select auth.uid()));

-- Følging: begge parter ser raden. Endringer bare via funksjonene.
drop policy if exists "se egne følgerelasjoner" on public.follows;
create policy "se egne følgerelasjoner" on public.follows for select to authenticated
  using (follower = (select auth.uid()) or followee = (select auth.uid()));

drop policy if exists "se egne blokkeringer" on public.blocks;
create policy "se egne blokkeringer" on public.blocks for select to authenticated
  using (blocker = (select auth.uid()));

drop policy if exists "rapporter" on public.reports;
create policy "rapporter" on public.reports for insert to authenticated
  with check (reporter = (select auth.uid()) and reporter <> target);

-- Aktivitet: eier skriver; andre leser når can_see sier ja. Bare med sosial profil.
drop policy if exists "se aktivitet" on public.activities;
create policy "se aktivitet" on public.activities for select to authenticated
  using (public.can_see((select auth.uid()), user_id));
drop policy if exists "publiser egen aktivitet" on public.activities;
create policy "publiser egen aktivitet" on public.activities for insert to authenticated
  with check (user_id = (select auth.uid()) and public.has_social((select auth.uid())));
drop policy if exists "endre egen aktivitet" on public.activities;
create policy "endre egen aktivitet" on public.activities for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "slett egen aktivitet" on public.activities;
create policy "slett egen aktivitet" on public.activities for delete to authenticated
  using (user_id = (select auth.uid()));

-- Reaksjoner: synlige for dem som ser økta; du kan reagere på økter du ser, og fjerne egne.
drop policy if exists "se reaksjoner" on public.reactions;
create policy "se reaksjoner" on public.reactions for select to authenticated
  using (public.can_see((select auth.uid()), activity_owner));
drop policy if exists "reager" on public.reactions;
create policy "reager" on public.reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and public.can_see((select auth.uid()), activity_owner));
drop policy if exists "bytt reaksjon" on public.reactions;
create policy "bytt reaksjon" on public.reactions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and public.can_see((select auth.uid()), activity_owner));
drop policy if exists "fjern reaksjon" on public.reactions;
create policy "fjern reaksjon" on public.reactions for delete to authenticated
  using (user_id = (select auth.uid()));

-- Utfordringer: bare deltakerne (og den som laget den) ser dem.
create or replace function public.in_challenge(c uuid, u uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.challenges where id = c and creator = u)
      or exists (select 1 from public.challenge_members where challenge_id = c and user_id = u);
$$;
drop policy if exists "se egne utfordringer" on public.challenges;
create policy "se egne utfordringer" on public.challenges for select to authenticated
  using (public.in_challenge(id, (select auth.uid())));
drop policy if exists "se deltakere" on public.challenge_members;
create policy "se deltakere" on public.challenge_members for select to authenticated
  using (public.in_challenge(challenge_id, (select auth.uid())));

-- Merker: synlige for den som kan se profilen (eller den står på ledertavler). Bare databasen deler ut.
alter table public.badges enable row level security;
drop policy if exists "se merker" on public.badges;
create policy "se merker" on public.badges for select to authenticated
  using (user_id = (select auth.uid()) or public.can_see((select auth.uid()), user_id)
         or (public.has_social((select auth.uid())) and exists (
               select 1 from public.social_profiles p where p.user_id = badges.user_id and p.active and p.visibility >= 2)
             and not public.is_blocked((select auth.uid()), user_id)));

-- Varsler: bare egne. Kan merkes som lest og slettes.
drop policy if exists "se egne varsler" on public.notifications;
create policy "se egne varsler" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "merk varsler lest" on public.notifications;
create policy "merk varsler lest" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "slett egne varsler" on public.notifications;
create policy "slett egne varsler" on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------- Funksjoner appen kaller (rpc) ----------

/* Følg en bruker. Åpen konto: godtatt med en gang. Ellers: forespørsel. Gir ny status. */
create or replace function public.follow_user(target uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); vis smallint; st text;
begin
  if me is null or target is null or me = target then raise exception 'ugyldig'; end if;
  if not exists (select 1 from public.social_profiles where user_id = me and active) then raise exception 'mangler sosial profil'; end if;
  select visibility into vis from public.social_profiles where user_id = target and active;
  if vis is null or public.is_blocked(me, target) then raise exception 'fant ikke brukeren'; end if;
  st := case when vis = 3 then 'accepted' else 'pending' end;
  insert into public.follows (follower, followee, status, accepted_at)
  values (me, target, st, case when st = 'accepted' then now() end)
  on conflict (follower, followee) do nothing;
  select status into st from public.follows where follower = me and followee = target;
  if found then
    perform public.notify(target, case when st = 'accepted' then 'new_follower' else 'follow_request' end, me)
    where not exists (select 1 from public.notifications n where n.user_id = target and n.actor = me
                      and n.kind in ('new_follower', 'follow_request') and n.created_at > now() - interval '1 day');
  end if;
  return st;
end $$;

/* Slutt å følge (eller trekk tilbake en forespørsel). */
create or replace function public.unfollow_user(target uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.follows where follower = auth.uid() and followee = target;
$$;

/* Godta en følgeforespørsel. */
create or replace function public.accept_follower(requester uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  update public.follows set status = 'accepted', accepted_at = now()
  where follower = requester and followee = me and status = 'pending';
  if found then perform public.notify(requester, 'follow_accepted', me); end if;
end $$;

/* Avslå en forespørsel, eller fjern en følger. */
create or replace function public.remove_follower(requester uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.follows where follower = requester and followee = auth.uid();
$$;

/* Følgere du ikke følger tilbake (til «Behold dem som følgere?» når du går fra Åpen til strengere). */
create or replace function public.followers_not_followed_back()
returns table (user_id uuid, handle text, display_name text, color text)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.handle, p.display_name, p.color
  from public.follows f join public.social_profiles p on p.user_id = f.follower
  where f.followee = auth.uid() and f.status = 'accepted'
    and not exists (select 1 from public.follows b where b.follower = auth.uid() and b.followee = f.follower and b.status = 'accepted')
  order by p.display_name;
$$;

/* Fjern mange følgere på én gang (fra samme dialog). */
create or replace function public.remove_followers(requesters uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.follows where followee = auth.uid() and follower = any(requesters);
  get diagnostics n = row_count;
  return n;
end $$;

/* Blokker: fjerner følging begge veier og utfordringsinvitasjoner mellom dere. */
create or replace function public.block_user(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or target is null or me = target then raise exception 'ugyldig'; end if;
  insert into public.blocks (blocker, blocked) values (me, target) on conflict do nothing;
  delete from public.follows where (follower = me and followee = target) or (follower = target and followee = me);
  delete from public.reactions where (user_id = target and activity_owner = me) or (user_id = me and activity_owner = target);
  delete from public.notifications where (user_id = me and actor = target) or (user_id = target and actor = me);
end $$;

create or replace function public.unblock_user(target uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.blocks where blocker = auth.uid() and blocked = target;
$$;

/* Minste offentlige info om personer du har noe med å gjøre: følgerelasjon (alle statuser), kan se,
   eller på ledertavle. Brukes til lister over forespørsler, følgere og deltakere. */
create or replace function public.people(ids uuid[])
returns table (user_id uuid, handle text, display_name text, color text, visibility smallint, tier_index smallint)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.handle, p.display_name, p.color, p.visibility,
         case when public.can_see(auth.uid(), p.user_id) or p.visibility >= 2 then p.tier_index end
  from public.social_profiles p
  where p.user_id = any(ids) and p.active and not public.is_blocked(auth.uid(), p.user_id)
    and (p.user_id = auth.uid()
         or public.can_see(auth.uid(), p.user_id)
         or p.visibility >= 2
         or exists (select 1 from public.follows f where (f.follower = auth.uid() and f.followee = p.user_id) or (f.follower = p.user_id and f.followee = auth.uid()))
         or exists (select 1 from public.challenge_members a join public.challenge_members b on a.challenge_id = b.challenge_id
                    where a.user_id = auth.uid() and b.user_id = p.user_id));
$$;

/* Finn en bruker på eksakt @brukernavn (alle nivåer, så private kontoer kan få forespørsler). */
create or replace function public.find_by_handle(h text)
returns table (user_id uuid, handle text, display_name text, color text, visibility smallint)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.handle, p.display_name, p.color, p.visibility
  from public.social_profiles p
  where p.handle = lower(btrim(ltrim(btrim(h), '@'))) and p.active and auth.uid() is not null
    and not public.is_blocked(auth.uid(), p.user_id);
$$;

/* Er brukernavnet ledig? */
create or replace function public.handle_available(h text)
returns boolean language sql stable security definer set search_path = '' as $$
  select lower(h) ~ '^[a-z0-9_.]{3,20}$'
     and public.name_problem(lower(h), '') is null
     and not exists (select 1 from public.social_profiles where handle = lower(h) and user_id <> auth.uid());
$$;

/* Oppdag: åpne kontoer, søk på navn eller brukernavn. Krever egen aktiv sosial profil. */
create or replace function public.discover(q text default '', lim integer default 30)
returns table (user_id uuid, handle text, display_name text, color text, tier_index smallint, following boolean)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.handle, p.display_name, p.color, p.tier_index,
         exists (select 1 from public.follows f where f.follower = auth.uid() and f.followee = p.user_id)
  from public.social_profiles p
  where p.visibility = 3 and p.active and p.user_id <> auth.uid()
    and exists (select 1 from public.social_profiles me where me.user_id = auth.uid() and me.active)
    and not public.is_blocked(auth.uid(), p.user_id)
    and (coalesce(btrim(q), '') = '' or p.handle ilike '%' || btrim(q) || '%' or p.display_name ilike '%' || btrim(q) || '%')
  order by (select max(a.started_at) from public.activities a where a.user_id = p.user_id) desc nulls last, p.display_name
  limit least(greatest(lim, 1), 100);
$$;

/* Ledertavler. Bare for brukere på nivå 2 eller 3, og viser bare brukere på nivå 2 eller 3.
   board: 'level' (styrkenivå), 'gain' (nivåpoeng økt siden `since`), 'workouts' (økter siden `since`),
          'lift' (poeng på ett løft).
   'gain': nåværende poeng minus poengene etter siste økt før `since` (eller første økt etter, om ingen før).
   scope: 'all', 'tier' (bare de på ditt styrkenivå) eller 'following' (de du følger, og deg selv). */
create or replace function public.leaderboard(board text, scope text default 'all', exercise text default null,
                                              since timestamptz default date_trunc('month', now()), lim integer default 50)
returns table (rank bigint, user_id uuid, handle text, display_name text, color text, tier_index smallint, value numeric)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare me uuid := auth.uid();
begin
  if not exists (select 1 from public.social_profiles where user_id = me and active and visibility >= 2) then
    raise exception 'ledertavler krever nivå 2 eller 3';
  end if;
  return query
  with pool as (
    select p.* from public.social_profiles p
    where p.active and p.visibility >= 2 and not public.is_blocked(me, p.user_id)
      and (scope = 'all' or p.user_id = me
           or (scope = 'tier' and p.tier_index = (select mine.tier_index from public.social_profiles mine where mine.user_id = me))
           or (scope = 'following' and exists (select 1 from public.follows f where f.follower = me and f.followee = p.user_id and f.status = 'accepted')))
  ), scored as (
    select p.user_id, p.handle, p.display_name, p.color, p.tier_index,
      case board
        when 'level' then p.score
        when 'lift' then (p.lift_scores ->> exercise)::numeric
        when 'workouts' then (select count(*)::numeric from public.activities a where a.user_id = p.user_id and a.started_at >= since)
        when 'gain' then p.score - coalesce(
          (select (a.data -> 'tier' ->> 'score')::numeric from public.activities a
           where a.user_id = p.user_id and a.started_at < since and a.data -> 'tier' ->> 'score' is not null
           order by a.started_at desc limit 1),
          (select (a.data -> 'tier' ->> 'score')::numeric from public.activities a
           where a.user_id = p.user_id and a.started_at >= since and a.data -> 'tier' ->> 'score' is not null
           order by a.started_at asc limit 1))
      end as v
    from pool p
  )
  select rank() over (order by s.v desc), s.user_id, s.handle, s.display_name, s.color, s.tier_index, round(s.v, 1)
  from scored s where s.v is not null and s.v > 0
  order by s.v desc, s.display_name
  limit least(greatest(lim, 1), 200);
end $$;

/* Lag en utfordring og inviter folk. Bare de du kan utfordre blir invitert. Gir utfordringens id. */
create or replace function public.create_challenge(kind text, title text, starts_at timestamptz, ends_at timestamptz,
                                                   invitees uuid[], exercise_id text default null, target numeric default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); cid uuid; u uuid;
begin
  if not exists (select 1 from public.social_profiles where user_id = me and active) then raise exception 'mangler sosial profil'; end if;
  if coalesce(array_length(invitees, 1), 0) = 0 or array_length(invitees, 1) > 50 then raise exception 'inviter 1–50 personer'; end if;
  insert into public.challenges (creator, kind, title, starts_at, ends_at, exercise_id, target)
  values (me, kind, btrim(title), starts_at, ends_at, exercise_id, target) returning id into cid;
  insert into public.challenge_members (challenge_id, user_id, status, joined_at) values (cid, me, 'joined', now());
  foreach u in array invitees loop
    if public.can_challenge(me, u) then
      insert into public.challenge_members (challenge_id, user_id, status) values (cid, u, 'invited') on conflict do nothing;
      if found then perform public.notify(u, 'challenge_invite', me, jsonb_build_object('challenge_id', cid, 'title', btrim(title))); end if;
    end if;
  end loop;
  if (select count(*) from public.challenge_members where challenge_id = cid) < 2 then
    raise exception 'ingen av dem kan utfordres';
  end if;
  return cid;
end $$;

/* Svar på en invitasjon (bli med eller avslå). */
create or replace function public.respond_challenge(challenge uuid, accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c public.challenges;
begin
  update public.challenge_members set status = case when accept then 'joined' else 'declined' end,
         joined_at = case when accept then now() end
  where challenge_id = challenge and user_id = me and status = 'invited';
  if found and accept then
    select * into c from public.challenges where id = challenge;
    perform public.notify(c.creator, 'challenge_joined', me, jsonb_build_object('challenge_id', challenge, 'title', c.title));
  end if;
end $$;

/* Forlat en utfordring. Forlater den som laget den, slettes utfordringen. */
create or replace function public.leave_challenge(challenge uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if exists (select 1 from public.challenges where id = challenge and creator = me) then
    delete from public.challenges where id = challenge;
  else
    delete from public.challenge_members where challenge_id = challenge and user_id = me;
  end if;
end $$;

/* Stillingen i en utfordring, regnet ut fra publiserte økter (ikke tall appen sender inn). */
drop function if exists public.challenge_standings(uuid);
/* Stillingen uten tilgangssjekk (brukes av databasen selv, f.eks. når merker deles ut). */
create or replace function public.standings_of(challenge uuid)
returns table (rank bigint, user_id uuid, value numeric, reached_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare c public.challenges;
begin
  select * into c from public.challenges where id = challenge;
  return query
  with m as (
    select cm.user_id from public.challenge_members cm where cm.challenge_id = challenge and cm.status = 'joined'
  ), inside as (
    select a.* from public.activities a join m on m.user_id = a.user_id
    where a.started_at >= c.starts_at and a.started_at < c.ends_at
  ), v as (
    select m.user_id,
      case c.kind
        when 'workouts' then (select count(*)::numeric from inside i where i.user_id = m.user_id)
        when 'volume' then (select coalesce(sum((i.data ->> 'volume_kg')::numeric), 0) from inside i where i.user_id = m.user_id)
        when 'weekly' then (select count(*)::numeric from (
            select date_trunc('week', i.started_at) w from inside i where i.user_id = m.user_id
            group by 1 having count(*) >= c.target) weeks)
        when 'lift' then greatest(0,
            coalesce((select max((i.data -> 'lifts' ->> c.exercise_id)::numeric) from inside i where i.user_id = m.user_id), 0)
          - coalesce((select max((a.data -> 'lifts' ->> c.exercise_id)::numeric) from public.activities a
                      where a.user_id = m.user_id and a.started_at < c.starts_at),
                     (select max((i.data -> 'lifts' ->> c.exercise_id)::numeric) from inside i where i.user_id = m.user_id
                      and i.started_at = (select min(j.started_at) from inside j where j.user_id = m.user_id
                                          and j.data -> 'lifts' ? c.exercise_id)), 0))
        when 'goal' then coalesce((select max((i.data -> 'lifts' ->> c.exercise_id)::numeric) from inside i where i.user_id = m.user_id), 0)
      end as val,
      -- Første økt der målet ble nådd (bare «goal»).
      case when c.kind = 'goal' then (select min(i.started_at) from inside i where i.user_id = m.user_id
                                      and (i.data -> 'lifts' ->> c.exercise_id)::numeric >= c.target) end as reached
    from m
  )
  select rank() over (order by v.reached asc nulls last, v.val desc), v.user_id, round(v.val, 1), v.reached
  from v order by v.reached asc nulls last, v.val desc;
end $$;

/* Stillingen for deltakerne (appen kaller denne). */
create or replace function public.challenge_standings(challenge uuid)
returns table (rank bigint, user_id uuid, value numeric, reached_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.in_challenge(challenge, auth.uid()) then raise exception 'ikke med i utfordringen'; end if;
  return query select * from public.standings_of(challenge);
end $$;

/* Verdier på en ledertavle for én periode (alle på nivå 2 og 3), uten tilgangssjekk. */
create or replace function public.board_values(board text, since timestamptz, until timestamptz)
returns table (user_id uuid, tier_index smallint, value numeric)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.tier_index,
    case board
      when 'level' then p.score
      when 'workouts' then (select count(*)::numeric from public.activities a where a.user_id = p.user_id and a.started_at >= since and a.started_at < until)
      when 'gain' then p.score - coalesce(
        (select (a.data -> 'tier' ->> 'score')::numeric from public.activities a
         where a.user_id = p.user_id and a.started_at < since and a.data -> 'tier' ->> 'score' is not null order by a.started_at desc limit 1),
        (select (a.data -> 'tier' ->> 'score')::numeric from public.activities a
         where a.user_id = p.user_id and a.started_at >= since and a.started_at < until and a.data -> 'tier' ->> 'score' is not null order by a.started_at asc limit 1))
    end
  from public.social_profiles p
  where p.active and p.visibility >= 2 and p.tier_index is not null;
$$;

/* Merker til vinnerne av utfordringer som er avgjort: ferdige (høyest verdi) eller «Først til målet»
   (den som nådde det først). Bare utfordringer med minst to deltakere. Trygg å kjøre ofte. */
create or replace function public.award_challenge_badges()
returns integer language plpgsql security definer set search_path = '' as $$
declare c public.challenges; w record; n integer := 0;
begin
  for c in
    select ch.* from public.challenges ch
    where (select count(*) from public.challenge_members m where m.challenge_id = ch.id and m.status = 'joined') >= 2
      and ((ch.kind <> 'goal' and ch.ends_at <= now()) or ch.kind = 'goal')
  loop
    for w in select * from public.standings_of(c.id) s
             where s.rank = 1 and (case when c.kind = 'goal' then s.reached_at is not null else s.value > 0 end)
    loop
      insert into public.badges (user_id, kind, ref, title)
      values (w.user_id, 'challenge', 'challenge:' || c.id, c.title)
      on conflict (user_id, ref) do nothing;
      if found then
        n := n + 1;
        perform public.notify(w.user_id, 'badge', null, jsonb_build_object('badge_kind', 'challenge', 'title', c.title, 'challenge_id', c.id));
      end if;
    end loop;
  end loop;
  return n;
end $$;

/* Merker til #1 på hver ledertavle innenfor hvert styrkenivå for måneden som begynner `month`.
   Krever minst to på samme nivå med en verdi over 0. Trygg å kjøre flere ganger. */
create or replace function public.award_monthly_badges(month date)
returns integer language plpgsql security definer set search_path = '' as $$
declare b text; w record; n integer := 0;
  since timestamptz := date_trunc('month', month::timestamptz);
  until timestamptz := date_trunc('month', month::timestamptz) + interval '1 month';
begin
  foreach b in array array['level', 'gain', 'workouts'] loop
    for w in
      with v as (select * from public.board_values(b, since, until) x where x.value > 0),
      ranked as (select v.*, rank() over (partition by v.tier_index order by v.value desc) r,
                        count(*) over (partition by v.tier_index) cnt from v)
      select * from ranked where r = 1 and cnt >= 2
    loop
      insert into public.badges (user_id, kind, ref, board, tier_index, period)
      values (w.user_id, 'board', format('board:%s:%s:%s', b, w.tier_index, to_char(since, 'YYYY-MM')), b, w.tier_index, since::date)
      on conflict (user_id, ref) do nothing;
      if found then
        n := n + 1;
        perform public.notify(w.user_id, 'badge', null,
          jsonb_build_object('badge_kind', 'board', 'board', b, 'tier_index', w.tier_index, 'period', to_char(since, 'YYYY-MM')));
      end if;
    end loop;
  end loop;
  return n;
end $$;

-- Planlagte jobber (bare der pg_cron finnes, som i Supabase): utfordringer hver time, ledertavler den 1. hver måned.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobname) from cron.job where jobname in ('social-challenge-badges', 'social-monthly-badges');
    perform cron.schedule('social-challenge-badges', '7 * * * *', 'select public.award_challenge_badges()');
    perform cron.schedule('social-monthly-badges', '15 0 1 * *', $j$select public.award_monthly_badges((date_trunc('month', now()) - interval '1 day')::date)$j$);
  end if;
end $$;

/* Reaksjon gir varsel til eieren (høyst ett per person og økt). */
create or replace function public.reaction_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.notifications n where n.user_id = new.activity_owner and n.actor = new.user_id
                 and n.kind = 'reaction' and n.payload ->> 'activity_id' = new.activity_id) then
    perform public.notify(new.activity_owner, 'reaction', new.user_id, jsonb_build_object('activity_id', new.activity_id, 'emoji', new.emoji));
  end if;
  return new;
end $$;
drop trigger if exists reaction_notify on public.reactions;
create trigger reaction_notify after insert on public.reactions for each row execute function public.reaction_notify();

-- ---------- Tilganger ----------

grant select, insert, update, delete on public.social_profiles, public.activities, public.reactions, public.notifications to authenticated;
grant select on public.follows, public.blocks, public.challenges, public.challenge_members, public.badges to authenticated;
grant insert on public.reports to authenticated;
revoke all on public.social_profiles, public.follows, public.blocks, public.reports, public.activities, public.reactions,
  public.challenges, public.challenge_members, public.notifications, public.badges from anon;
grant select, insert, update, delete on public.badges to service_role;
grant select, insert, update, delete on public.social_profiles, public.follows, public.blocks, public.reports, public.activities,
  public.reactions, public.challenges, public.challenge_members, public.notifications to service_role;

do $$
declare f text;
begin
  foreach f in array array[
    'name_problem(text, text)', 'has_social(uuid)', 'is_blocked(uuid, uuid)', 'can_see(uuid, uuid)', 'mutual(uuid, uuid)', 'can_challenge(uuid, uuid)',
    'notify(uuid, text, uuid, jsonb)', 'in_challenge(uuid, uuid)',
    'follow_user(uuid)', 'unfollow_user(uuid)', 'accept_follower(uuid)', 'remove_follower(uuid)',
    'followers_not_followed_back()', 'remove_followers(uuid[])', 'block_user(uuid)', 'unblock_user(uuid)',
    'people(uuid[])', 'find_by_handle(text)', 'handle_available(text)', 'discover(text, integer)',
    'leaderboard(text, text, text, timestamptz, integer)',
    'create_challenge(text, text, timestamptz, timestamptz, uuid[], text, numeric)',
    'respond_challenge(uuid, boolean)', 'leave_challenge(uuid)', 'challenge_standings(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- Disse skal bare kalles av databasen selv (og planlagte jobber), ikke av appen.
  execute 'revoke execute on function public.notify(uuid, text, uuid, jsonb) from authenticated';
  foreach f in array array['standings_of(uuid)', 'board_values(text, timestamptz, timestamptz)', 'award_challenge_badges()', 'award_monthly_badges(date)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

-- ============================================================
-- 013_suggestions.sql
-- ============================================================

-- RepGrade 1.4: forslag til folk å følge («Oppdag» i feeden), også private kontoer.
--
-- Private kontoer kan nå vises i forslag og i navnesøk, men bare med navn, @brukernavn og farge.
-- Økter og nivå er fortsatt skjult til forespørselen er godtatt (can_see er uendret).
-- Brukere under 16 år vises aldri for andre. Hver bruker kan slå det av: «Vis meg i forslag» (suggestable).
-- Trygt å kjøre flere ganger.

alter table public.social_profiles add column if not exists suggestable boolean not null default true;

/* Kan `owner` foreslås for `viewer`? Aktiv, 16+, ikke blokkert, og enten åpen eller har sagt ja til forslag. */
create or replace function public.suggestable_for(viewer uuid, owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select viewer <> owner
    and public.has_social(viewer)
    and exists (select 1 from public.social_profiles p where p.user_id = owner and p.active and p.is_16_plus
                and (p.visibility = 3 or p.suggestable))
    and not public.is_blocked(viewer, owner);
$$;

/* Forslag til folk å følge: felles venner først (folk du følger som følger dem), så de som følger deg,
   så de sist aktive. Viser ikke dem du allerede følger eller har spurt, eller som har spurt deg. Nivå bare når du har lov å se det. */
create or replace function public.suggestions(lim integer default 20)
returns table (user_id uuid, handle text, display_name text, color text, visibility smallint, tier_index smallint,
               mutual_count integer, mutual_names text[], follows_you boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as id),
  my_following as (
    select f.followee from public.follows f, me where f.follower = me.id and f.status = 'accepted'
  ),
  cand as (
    select p.* from public.social_profiles p, me
    where public.suggestable_for(me.id, p.user_id)
      and not exists (select 1 from public.follows f where f.follower = me.id and f.followee = p.user_id)
      -- De som har spurt deg står allerede under Forespørsler.
      and not exists (select 1 from public.follows f where f.follower = p.user_id and f.followee = me.id and f.status = 'pending')
  ),
  scored as (
    select c.*,
      (select count(*)::int from public.follows f join my_following m on m.followee = f.follower
       where f.followee = c.user_id and f.status = 'accepted') as mutual,
      exists (select 1 from public.follows f, me where f.follower = c.user_id and f.followee = me.id) as fy,
      (select max(a.started_at) from public.activities a where a.user_id = c.user_id) as last_active
    from cand c
  )
  select s.user_id, s.handle, s.display_name, s.color, s.visibility,
    case when s.visibility >= 2 or public.can_see((select id from me), s.user_id) then s.tier_index end,
    s.mutual,
    array(select mp.display_name from public.follows f
          join my_following m on m.followee = f.follower
          join public.social_profiles mp on mp.user_id = f.follower
          where f.followee = s.user_id and f.status = 'accepted' and mp.active
          order by mp.display_name limit 2),
    s.fy
  from scored s
  order by s.mutual desc, s.fy desc, s.last_active desc nulls last, s.display_name
  limit least(greatest(lim, 1), 100);
$$;

/* Navnesøk og Oppdag: nå også private kontoer som kan foreslås (16+, ikke slått av). */
create or replace function public.discover(q text default '', lim integer default 30)
returns table (user_id uuid, handle text, display_name text, color text, tier_index smallint, following boolean)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.handle, p.display_name, p.color,
         case when p.visibility >= 2 or public.can_see(auth.uid(), p.user_id) then p.tier_index end,
         exists (select 1 from public.follows f where f.follower = auth.uid() and f.followee = p.user_id)
  from public.social_profiles p
  where public.suggestable_for(auth.uid(), p.user_id)
    and (coalesce(btrim(q), '') = '' or p.handle ilike '%' || btrim(q) || '%' or p.display_name ilike '%' || btrim(q) || '%')
  order by (p.visibility = 3) desc, (select max(a.started_at) from public.activities a where a.user_id = p.user_id) desc nulls last, p.display_name
  limit least(greatest(lim, 1), 100);
$$;

/* Antall følgere og hvor mange de følger (godtatte). Vises for alle aktive profiler du ikke er blokkert fra. */
create or replace function public.follow_counts(target uuid)
returns table (followers integer, following integer)
language sql stable security definer set search_path = '' as $$
  select (select count(*)::int from public.follows f join public.social_profiles p on p.user_id = f.follower and p.active
          where f.followee = target and f.status = 'accepted'),
         (select count(*)::int from public.follows f join public.social_profiles p on p.user_id = f.followee and p.active
          where f.follower = target and f.status = 'accepted')
  where public.has_social(auth.uid()) and not public.is_blocked(auth.uid(), target)
    and exists (select 1 from public.social_profiles p where p.user_id = target and (p.active or p.user_id = auth.uid()));
$$;

/* «people» (navn til lister): også de som har reagert på økter du kan se, så kudos-lista viser navn. */
create or replace function public.people(ids uuid[])
returns table (user_id uuid, handle text, display_name text, color text, visibility smallint, tier_index smallint)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.handle, p.display_name, p.color, p.visibility,
         case when public.can_see(auth.uid(), p.user_id) or p.visibility >= 2 then p.tier_index end
  from public.social_profiles p
  where p.user_id = any(ids) and p.active and not public.is_blocked(auth.uid(), p.user_id)
    and (p.user_id = auth.uid()
         or public.can_see(auth.uid(), p.user_id)
         or p.visibility >= 2
         or public.suggestable_for(auth.uid(), p.user_id)
         or exists (select 1 from public.follows f where (f.follower = auth.uid() and f.followee = p.user_id) or (f.follower = p.user_id and f.followee = auth.uid()))
         or exists (select 1 from public.challenge_members a join public.challenge_members b on a.challenge_id = b.challenge_id
                    where a.user_id = auth.uid() and b.user_id = p.user_id)
         or exists (select 1 from public.reactions r where r.user_id = p.user_id and public.can_see(auth.uid(), r.activity_owner)));
$$;

do $$
declare f text;
begin
  foreach f in array array['suggestable_for(uuid, uuid)', 'suggestions(integer)', 'discover(text, integer)', 'follow_counts(uuid)', 'people(uuid[])'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ============================================================
-- 014_heaviest.sql
-- ============================================================

-- RepGrade 1.4.1: løfteutfordringer («Først til målet» og «Størst fremgang») regnes fra den tyngste vekten
-- du faktisk løftet (kilo på stanga i et fullført set), ikke beregnet 1RM.
-- Tallet regnes fra settene i hver delte økt (activities.data.exercises), så gamle økter teller med en gang.
-- Oppvarmingssett og øvelser med kroppsvekt (der vekten bare er ekstravekten) teller ikke.
-- Trygt å kjøre flere ganger.

/* Tyngste vekt løftet i en økt for én øvelse (minst 1 rep, ikke oppvarming). null hvis øvelsen ikke er med. */
create or replace function public.heaviest(d jsonb, ex text)
returns numeric language sql immutable set search_path = '' as $$
  select max((s ->> 'weight')::numeric)
  from jsonb_array_elements(coalesce(d -> 'exercises', '[]'::jsonb)) e,
       jsonb_array_elements(coalesce(e -> 'sets', '[]'::jsonb)) s
  where e ->> 'exercise_id' = ex and coalesce(e ->> 'kind', 'weight') = 'weight'
    and coalesce((s ->> 'reps')::numeric, 0) >= 1 and coalesce(s ->> 'set_type', 'normal') <> 'warmup'
    and (s ->> 'weight')::numeric > 0;
$$;
revoke all on function public.heaviest(jsonb, text) from public, anon;
grant execute on function public.heaviest(jsonb, text) to authenticated;

create or replace function public.standings_of(challenge uuid)
returns table (rank bigint, user_id uuid, value numeric, reached_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare c public.challenges;
begin
  select * into c from public.challenges where id = challenge;
  return query
  with m as (
    select cm.user_id from public.challenge_members cm where cm.challenge_id = challenge and cm.status = 'joined'
  ), inside as (
    select a.* from public.activities a join m on m.user_id = a.user_id
    where a.started_at >= c.starts_at and a.started_at < c.ends_at
  ), v as (
    select m.user_id,
      case c.kind
        when 'workouts' then (select count(*)::numeric from inside i where i.user_id = m.user_id)
        when 'volume' then (select coalesce(sum((i.data ->> 'volume_kg')::numeric), 0) from inside i where i.user_id = m.user_id)
        when 'weekly' then (select count(*)::numeric from (
            select date_trunc('week', i.started_at) w from inside i where i.user_id = m.user_id
            group by 1 having count(*) >= c.target) weeks)
        when 'lift' then greatest(0,
            coalesce((select max(public.heaviest(i.data, c.exercise_id)) from inside i where i.user_id = m.user_id), 0)
          - coalesce((select max(public.heaviest(a.data, c.exercise_id)) from public.activities a
                      where a.user_id = m.user_id and a.started_at < c.starts_at),
                     (select max(public.heaviest(i.data, c.exercise_id)) from inside i where i.user_id = m.user_id
                      and i.started_at = (select min(j.started_at) from inside j where j.user_id = m.user_id
                                          and public.heaviest(j.data, c.exercise_id) is not null)), 0))
        when 'goal' then coalesce((select max(public.heaviest(i.data, c.exercise_id)) from inside i where i.user_id = m.user_id), 0)
      end as val,
      -- Første økt der målet ble nådd (bare «goal»).
      case when c.kind = 'goal' then (select min(i.started_at) from inside i where i.user_id = m.user_id
                                      and public.heaviest(i.data, c.exercise_id) >= c.target) end as reached
    from m
  )
  select rank() over (order by v.reached asc nulls last, v.val desc), v.user_id, round(v.val, 1), v.reached
  from v order by v.reached asc nulls last, v.val desc;
end $$;

revoke all on function public.standings_of(uuid) from public, anon, authenticated;

-- ============================================================
-- 015_strength_integrity.sql
-- ============================================================

-- RepGrade 1.4: ledertavlene stoler ikke lenger på tallene telefonen sender.
--
-- Styrkenivået regnes ut på telefonen fra kroppsvekten, som aldri forlater telefonen. Serveren kan derfor
-- ikke regne det ut selv, men den sjekker det:
--   1. score og tier_index tas aldri fra telefonen. De regnes ut på nytt her fra poengene per løft
--      (sterkeste løft i press, trekk og bein, snittet av de tre), samme formel som src/lib/strength.ts.
--   2. Poeng per løft (lift_scores): bare løftene som teller (ranked_lifts), 0–100, maskinløft høyst 59,9.
--   3. Bevis: et løft teller bare hvis det finnes i en delt økt (activities) de siste 30 dagene.
--   4. Troverdighet: poengene for et løft kan ikke være høyere enn det tyngste delte settet kunne gitt
--      selv for en svært lett person (45 kg, de rauseste standardene), og kan stige høyst 10 poeng per døgn.
--   5. «Fremgang»-tavla bruker serverens egen poenghistorikk (score_history), ikke nivået telefonen la i økta.
--   6. Urealistiske sets (over 600 kg eller over 100 reps) teller ikke i utfordringer.
-- Eldre app-versjoner som skriver score direkte får ingen feil: verdiene blir bare regnet ut på nytt.
-- Trygt å kjøre flere ganger.

-- ---------- Løftene som teller, med de rauseste standardene (kvinner) ----------
-- Speiler RANKED og STANDARDS[…].female i src/lib/strength.ts (sjekkes av src/lib/strengthSql.test.ts).
create table if not exists public.ranked_lifts (
  exercise_id text primary key,
  category text not null check (category in ('push', 'pull', 'legs')),
  factor numeric not null check (factor > 0),
  bw_load boolean not null default false,
  machine boolean not null default false,
  -- 1RM / kroppsvekt (omregnet til ankerløftet) ved poeng 10, 30, 50, 70, 85 og 98
  anchors numeric[] not null check (array_length(anchors, 1) = 6)
);
alter table public.ranked_lifts enable row level security;
revoke all on public.ranked_lifts from public, anon, authenticated;

insert into public.ranked_lifts (exercise_id, category, factor, bw_load, machine, anchors) values
  ('ex-benkpress', 'push', 1, false, false, '{0.3,0.5,0.8,1.15,1.5,1.85}'),
  ('ex-skrabenk', 'push', 0.85, false, false, '{0.3,0.5,0.8,1.15,1.5,1.85}'),
  ('ex-smal-benkpress', 'push', 0.9, false, false, '{0.3,0.5,0.8,1.15,1.5,1.85}'),
  ('ex-militaerpress', 'push', 1, false, false, '{0.2,0.35,0.5,0.7,0.95,1.2}'),
  ('ex-benkpress-med-manualer', 'push', 0.4, false, false, '{0.3,0.5,0.8,1.15,1.5,1.85}'),
  ('ex-skrabenk-med-manualer', 'push', 0.35, false, false, '{0.3,0.5,0.8,1.15,1.5,1.85}'),
  ('ex-pull-ups', 'pull', 1, true, false, '{0.9,1.0,1.15,1.4,1.65,1.95}'),
  ('ex-stangroing', 'pull', 1, false, false, '{0.3,0.5,0.75,1.05,1.35,1.7}'),
  ('ex-nedtrekk', 'pull', 0.95, false, true, '{0.9,1.0,1.15,1.4,1.65,1.95}'),
  ('ex-bicepscurl-med-manualer', 'pull', 1, false, false, '{0.06,0.09,0.14,0.2,0.26,0.33}'),
  ('ex-kneboy', 'legs', 1, false, false, '{0.5,0.8,1.2,1.7,2.3,2.8}'),
  ('ex-markloft', 'legs', 1, false, false, '{0.65,1.0,1.45,2.0,2.6,3.2}'),
  ('ex-rumensk-markloft', 'legs', 0.75, false, false, '{0.65,1.0,1.45,2.0,2.6,3.2}'),
  ('ex-sumo-markloft', 'legs', 1, false, false, '{0.65,1.0,1.45,2.0,2.6,3.2}'),
  ('ex-trap-bar-markloft', 'legs', 1.05, false, false, '{0.65,1.0,1.45,2.0,2.6,3.2}'),
  ('ex-bulgarsk-splittboy', 'legs', 0.3, false, false, '{0.5,0.8,1.2,1.7,2.3,2.8}'),
  ('ex-beinpress', 'legs', 2.4, false, true, '{0.5,0.8,1.2,1.7,2.3,2.8}'),
  ('ex-hack-squat', 'legs', 1.15, false, true, '{0.5,0.8,1.2,1.7,2.3,2.8}'),
  ('ex-beinspark', 'legs', 0.7, false, true, '{0.5,0.8,1.2,1.7,2.3,2.8}')
on conflict (exercise_id) do update set
  category = excluded.category, factor = excluded.factor, bw_load = excluded.bw_load, machine = excluded.machine, anchors = excluded.anchors;

-- ---------- Formelen (samme som scoreFromRatio i src/lib/strength.ts) ----------
create or replace function public.score_from_ratio(ratio numeric, a numeric[])
returns numeric language plpgsql immutable set search_path = '' as $$
declare s numeric[] := array[10, 30, 50, 70, 85, 98];
begin
  if ratio is null or ratio <= 0 then return 0; end if;
  if ratio <= a[1] then return ratio / a[1] * s[1]; end if;
  for i in 2..6 loop
    if ratio <= a[i] then return s[i - 1] + (ratio - a[i - 1]) / (a[i] - a[i - 1]) * (s[i] - s[i - 1]); end if;
  end loop;
  return least(100, s[6] + (ratio - a[6]) * (s[6] - s[5]) / (a[6] - a[5]));
end $$;

-- Sets i delte økter for én øvelse (arbeidssett, tall som er tall).
create or replace function public.shared_sets(u uuid, ex text, since timestamptz default '-infinity')
returns table (weight numeric, reps numeric)
language sql stable security definer set search_path = '' as $$
  select (s ->> 'weight')::numeric, (s ->> 'reps')::numeric
  from public.activities a,
       jsonb_array_elements(case when jsonb_typeof(a.data -> 'exercises') = 'array' then a.data -> 'exercises' else '[]'::jsonb end) e,
       jsonb_array_elements(case when jsonb_typeof(e -> 'sets') = 'array' then e -> 'sets' else '[]'::jsonb end) s
  where a.user_id = u and a.started_at >= since
    and e ->> 'exercise_id' = ex
    and jsonb_typeof(s -> 'weight') = 'number' and jsonb_typeof(s -> 'reps') = 'number'
    and coalesce(s ->> 'set_type', 'normal') <> 'warmup';
$$;

/* Er løftet trent i en delt økt de siste 30 dagene (minst én rep)? */
create or replace function public.shared_recently(u uuid, ex text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shared_sets(u, ex, now() - interval '30 days') x where x.reps >= 1);
$$;

/* Høyeste troverdige poeng for et løft: det tyngste delte settet (1–10 reps, høyst 600 kg) for en person på 45 kg
   med de rauseste standardene. null når serveren ikke har sett løftet i en delt økt. */
create or replace function public.max_lift_score(u uuid, ex text)
returns numeric language plpgsql stable security definer set search_path = '' as $$
declare r public.ranked_lifts; best numeric; bw constant numeric := 45;
begin
  select * into r from public.ranked_lifts where exercise_id = ex;
  if not found then return null; end if;
  select max((case when r.bw_load then bw + x.weight else x.weight end)
             * (case when x.reps = 1 then 1 else 1 + x.reps / 30 end) / bw / r.factor)
    into best
  from public.shared_sets(u, ex) x
  where x.reps between 1 and 10 and x.weight between 0 and 600 and (r.bw_load or x.weight > 0);
  if best is null then return null; end if;
  return case when r.machine then least(59.9, public.score_from_ratio(best, r.anchors)) else public.score_from_ratio(best, r.anchors) end;
end $$;

-- ---------- Vakta på den sosiale profilen ----------
alter table public.social_profiles add column if not exists lift_baseline jsonb not null default '{}'::jsonb;
alter table public.social_profiles add column if not exists baseline_at timestamptz;
alter table public.social_profiles drop constraint if exists social_profiles_lift_scores_size;
alter table public.social_profiles add constraint social_profiles_lift_scores_size check (pg_column_size(lift_scores) < 4000);

create or replace function public.social_strength_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  k text; v jsonb; s numeric; cap numeric; prev numeric; r public.ranked_lifts;
  clean jsonb := '{}'::jsonb; cat jsonb := '{}'::jsonb; total numeric;
  base jsonb; base_at timestamptz;
begin
  if tg_op = 'UPDATE' then
    -- Ingen endring i styrketallene (f.eks. nytt navn): behold alt som det var.
    if new.lift_scores is not distinct from old.lift_scores and new.score is not distinct from old.score
       and new.tier_index is not distinct from old.tier_index
       and current_setting('repgrade.recheck_strength', true) is distinct from 'on' then
      new.lift_baseline := old.lift_baseline;
      new.baseline_at := old.baseline_at;
      return new;
    end if;
    -- Utgangspunktet for «høyst 10 poeng per døgn»: verdiene da døgnet startet.
    base := old.lift_baseline;
    base_at := old.baseline_at;
    if base_at is null or base_at < now() - interval '24 hours' then
      base := coalesce(old.lift_scores, '{}'::jsonb);
      base_at := now();
    end if;
  else
    base := '{}'::jsonb;
    base_at := now();
  end if;

  if jsonb_typeof(new.lift_scores) = 'object' then
    -- Bare nøkler som er løft som teller (høyst 19), uansett hvor mye annet som sendes.
    for k, v in select j.key, j.value from jsonb_each(new.lift_scores) j where j.key in (select exercise_id from public.ranked_lifts) loop
      select * into r from public.ranked_lifts where exercise_id = k;
      if not found or jsonb_typeof(v) <> 'number' then continue; end if;
      if not public.shared_recently(new.user_id, k) then continue; end if;
      cap := public.max_lift_score(new.user_id, k);
      if cap is null then continue; end if;
      s := least(greatest((v #>> '{}')::numeric, 0), 100, cap);
      if r.machine then s := least(s, 59.9); end if;
      prev := (base ->> k)::numeric;
      if prev is not null then s := least(s, prev + 10); end if;
      s := round(s, 1);
      clean := clean || jsonb_build_object(k, s);
      cat := cat || jsonb_build_object(r.category, greatest(coalesce((cat ->> r.category)::numeric, 0), s));
    end loop;
  end if;

  new.lift_scores := clean;
  new.lift_baseline := base;
  new.baseline_at := base_at;
  if clean = '{}'::jsonb then
    new.score := null;
    new.tier_index := null;
  else
    total := (coalesce((cat ->> 'push')::numeric, 0) + coalesce((cat ->> 'pull')::numeric, 0) + coalesce((cat ->> 'legs')::numeric, 0)) / 3;
    new.score := round(total, 1);
    new.tier_index := least(9, greatest(0, floor(total / 10)))::smallint;
  end if;
  return new;
end $$;
-- Kjører etter social_profile_rules (triggere kjøres i navnerekkefølge).
drop trigger if exists social_strength_guard on public.social_profiles;
create trigger social_strength_guard before insert or update on public.social_profiles
  for each row execute function public.social_strength_guard();

-- ---------- Poenghistorikk (til «Fremgang») ----------
create table if not exists public.score_history (
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default clock_timestamp(),
  score numeric not null,
  primary key (user_id, at)
);
alter table public.score_history enable row level security;
revoke all on public.score_history from public, anon, authenticated;

create or replace function public.record_score()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.score is not null and (tg_op = 'INSERT' or new.score is distinct from old.score) then
    insert into public.score_history (user_id, at, score) values (new.user_id, clock_timestamp(), new.score) on conflict do nothing;
  end if;
  return null;
end $$;
drop trigger if exists social_score_history on public.social_profiles;
create trigger social_score_history after insert or update on public.social_profiles
  for each row execute function public.record_score();

-- ---------- Tavlene: «Fremgang» fra serverens historikk ----------
create or replace function public.leaderboard(board text, scope text default 'all', exercise text default null,
                                              since timestamptz default date_trunc('month', now()), lim integer default 50)
returns table (rank bigint, user_id uuid, handle text, display_name text, color text, tier_index smallint, value numeric)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare me uuid := auth.uid();
begin
  if not exists (select 1 from public.social_profiles where user_id = me and active and visibility >= 2) then
    raise exception 'ledertavler krever nivå 2 eller 3';
  end if;
  return query
  with pool as (
    select p.* from public.social_profiles p
    where p.active and p.visibility >= 2 and not public.is_blocked(me, p.user_id)
      and (scope = 'all' or p.user_id = me
           or (scope = 'tier' and p.tier_index = (select mine.tier_index from public.social_profiles mine where mine.user_id = me))
           or (scope = 'following' and exists (select 1 from public.follows f where f.follower = me and f.followee = p.user_id and f.status = 'accepted')))
  ), scored as (
    select p.user_id, p.handle, p.display_name, p.color, p.tier_index,
      case board
        when 'level' then p.score
        when 'lift' then (p.lift_scores ->> exercise)::numeric
        when 'workouts' then (select count(*)::numeric from public.activities a where a.user_id = p.user_id and a.started_at >= since)
        when 'gain' then p.score - coalesce(
          (select h.score from public.score_history h where h.user_id = p.user_id and h.at < since order by h.at desc limit 1),
          (select h.score from public.score_history h where h.user_id = p.user_id and h.at >= since order by h.at asc limit 1))
      end as v
    from pool p
  )
  select rank() over (order by s.v desc), s.user_id, s.handle, s.display_name, s.color, s.tier_index, round(s.v, 1)
  from scored s where s.v is not null and s.v > 0
  order by s.v desc, s.display_name
  limit least(greatest(lim, 1), 200);
end $$;

create or replace function public.board_values(board text, since timestamptz, until timestamptz)
returns table (user_id uuid, tier_index smallint, value numeric)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.tier_index,
    case board
      when 'level' then p.score
      when 'workouts' then (select count(*)::numeric from public.activities a where a.user_id = p.user_id and a.started_at >= since and a.started_at < until)
      when 'gain' then p.score - coalesce(
        (select h.score from public.score_history h where h.user_id = p.user_id and h.at < since order by h.at desc limit 1),
        (select h.score from public.score_history h where h.user_id = p.user_id and h.at >= since and h.at < until order by h.at asc limit 1))
    end
  from public.social_profiles p
  where p.active and p.visibility >= 2 and p.tier_index is not null;
$$;

-- ---------- Utfordringer: urealistiske sets (over 600 kg / 100 reps) teller ikke ----------
create or replace function public.heaviest(d jsonb, ex text)
returns numeric language sql immutable set search_path = '' as $$
  select max((s ->> 'weight')::numeric)
  from jsonb_array_elements(coalesce(d -> 'exercises', '[]'::jsonb)) e,
       jsonb_array_elements(coalesce(e -> 'sets', '[]'::jsonb)) s
  where e ->> 'exercise_id' = ex and coalesce(e ->> 'kind', 'weight') = 'weight'
    and coalesce((s ->> 'reps')::numeric, 0) between 1 and 100 and coalesce(s ->> 'set_type', 'normal') <> 'warmup'
    and (s ->> 'weight')::numeric > 0 and (s ->> 'weight')::numeric <= 600;
$$;

-- ---------- Tilgang: alt over er internt (kalles av triggere og tavlene) ----------
do $$
declare f text;
begin
  foreach f in array array['score_from_ratio(numeric, numeric[])', 'shared_sets(uuid, text, timestamptz)', 'shared_recently(uuid, text)',
                           'max_lift_score(uuid, text)', 'social_strength_guard()', 'record_score()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  execute 'revoke all on function public.leaderboard(text, text, text, timestamptz, integer) from public, anon';
  execute 'grant execute on function public.leaderboard(text, text, text, timestamptz, integer) to authenticated';
  execute 'revoke all on function public.board_values(text, timestamptz, timestamptz) from public, anon, authenticated';
end $$;

-- ---------- Sjekk alle eksisterende profiler på nytt (verdier som ikke holder, justeres ned) ----------
do $$
begin
  perform set_config('repgrade.recheck_strength', 'on', true);
  update public.social_profiles set lift_scores = lift_scores;
  perform set_config('repgrade.recheck_strength', 'off', true);
end $$;

-- ============================================================
-- 016_reports_errors.sql
-- ============================================================

-- RepGrade 1.4: rapporter havner hos eieren, og krasj i appen registreres (uten personopplysninger).
--
-- Rapporter: hver ny rad i public.reports kaller Edge-funksjonen «report-alert» (via pg_net), som sender
-- en e-post til eieren med Resend. Krever hemmelighetene «report_alert_url» og «report_alert_secret» i Vault
-- (se README, «Moderering»). Uten dem, eller om kallet feiler, lagres rapporten likevel.
-- Feil: appen sender krasj og synkfeil til public.client_errors via log_client_error(): appversjon, feilmelding,
-- hvor i appen og type enhet. Aldri bruker-id, e-post, navn eller treningsdata (appen vasker meldingen først).
-- Begrenset: høyst 300 nye per time, samme melding telles opp i stedet for å lagres på nytt, og alt slettes etter 90 dager.
-- Trygt å kjøre flere ganger.

-- ---------- Rapporter: status for behandling ----------
alter table public.reports add column if not exists status text not null default 'open';
alter table public.reports add column if not exists resolved_at timestamptz;
alter table public.reports add column if not exists note text;
alter table public.reports drop constraint if exists reports_status_check;
alter table public.reports add constraint reports_status_check check (status in ('open', 'resolved', 'dismissed'));

create or replace function public.report_alert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare url text; secret text;
begin
  -- Bare der pg_net og Vault finnes (Supabase). Lokalt og i tester gjør den ingenting.
  if not exists (select 1 from pg_extension where extname = 'pg_net') or to_regclass('vault.decrypted_secrets') is null then
    return null;
  end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into url using 'report_alert_url';
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into secret using 'report_alert_secret';
  if url is null or secret is null then return null; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using url, jsonb_build_object('report_id', new.id), jsonb_build_object('Content-Type', 'application/json', 'x-report-secret', secret);
  return null;
exception when others then
  -- Rapporten skal lagres selv om varselet ikke kan sendes.
  raise warning 'report_alert: %', sqlerrm;
  return null;
end $$;
revoke all on function public.report_alert() from public, anon, authenticated;
drop trigger if exists reports_alert on public.reports;
create trigger reports_alert after insert on public.reports for each row execute function public.report_alert();

-- ---------- Feil fra appen ----------
create table if not exists public.client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  occurrences integer not null default 1,
  app_version text check (char_length(app_version) <= 32),
  source text not null default 'error' check (source in ('render', 'error', 'promise', 'sync')),
  message text not null check (char_length(message) between 1 and 500),
  stack text check (char_length(stack) <= 4096),
  route text check (char_length(route) <= 200),
  platform text check (char_length(platform) <= 80)
);
create index if not exists client_errors_recent_idx on public.client_errors (last_seen_at desc);
alter table public.client_errors enable row level security;
revoke all on public.client_errors from public, anon, authenticated;

/* Registrer en feil fra appen. Kan kalles uten innlogging (krasj før innlogging teller også), men kan ikke lese noe. */
create or replace function public.log_client_error(app_version text, message text, stack text default null, route text default null,
                                                   platform text default null, source text default 'error')
returns void language plpgsql security definer set search_path = '' as $$
declare m text := left(btrim(coalesce(message, '')), 500); v text := left(app_version, 32); src text := coalesce(source, 'error');
begin
  if m = '' or src not in ('render', 'error', 'promise', 'sync') then return; end if;
  -- Samme feil (melding + versjon) siste døgnet: tell opp i stedet for en ny rad.
  update public.client_errors c set occurrences = c.occurrences + 1, last_seen_at = now()
  where c.message = m and c.app_version is not distinct from v and c.last_seen_at > now() - interval '1 day';
  if found then return; end if;
  -- Grense mot oversvømmelse: høyst 300 nye feil per time totalt.
  if (select count(*) from public.client_errors where created_at > now() - interval '1 hour') >= 300 then return; end if;
  insert into public.client_errors (app_version, source, message, stack, route, platform)
  values (v, src, m, left(stack, 4096), left(route, 200), left(platform, 80));
  -- Rydd av og til: feil eldre enn 90 dager slettes.
  if random() < 0.02 then
    delete from public.client_errors where last_seen_at < now() - interval '90 days';
  end if;
end $$;
revoke all on function public.log_client_error(text, text, text, text, text, text) from public;
grant execute on function public.log_client_error(text, text, text, text, text, text) to anon, authenticated;

-- ============================================================
-- 017_user_scoped_keys.sql
-- ============================================================

-- RepGrade 1.4: hver bruker har sine egne id-er. Fase 1 av 2.
--
-- Før: id var primærnøkkel i hele tabellen, så to brukere kunne kollidere (f.eks. to som importerte samme
-- øvelse fra Hevy). Synken løste det ved å gi raden ny id (rekey/ownId i src/db/sync.ts).
-- Nå: primærnøkkelen er (user_id, id), og appen sender med «on conflict (user_id, id)».
-- Fase 1 (denne fila): id er FORTSATT unik i hele tabellen (indeksen «<tabell>_id_key»), så eldre app-versjoner
-- som sender «on conflict (id)» virker som før. Kollisjoner repareres fortsatt av synken.
-- Fase 2 (supabase/pending/drop_global_id_keys.sql): fjerner den globale id-indeksen når alle har oppdatert.
-- Trygt å kjøre flere ganger.

do $$
declare t text; pk text; cols text;
begin
  foreach t in array array['exercises', 'routines', 'routine_exercises', 'workouts', 'workout_exercises', 'sets', 'profiles', 'bodyweights'] loop
    select c.conname, string_agg(a.attname, ',' order by array_position(c.conkey, a.attnum))
      into pk, cols
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.conrelid = format('public.%I', t)::regclass and c.contype = 'p'
    group by c.conname;
    if cols is distinct from 'user_id,id' then
      -- Eldre apper bruker «on conflict (id)»: behold id unik til fase 2.
      execute format('create unique index if not exists %I on public.%I (id)', t || '_id_key', t);
      execute format('alter table public.%I drop constraint %I', t, pk);
      execute format('alter table public.%I add primary key (user_id, id)', t);
    end if;
  end loop;
end $$;

-- ============================================================
-- 018_clamp_updated_at.sql
-- ============================================================

-- RepGrade 1.4: en telefon med feil klokke kan ikke vinne for alltid.
--
-- Synken lar siste endring vinne etter updated_at, som telefonen setter med sin egen klokke. Står klokka langt
-- fram (f.eks. et år), ville endringene derfra slått alle nyere endringer fra andre enheter. Serveren kapper derfor
-- updated_at til sin egen tid + 5 minutter. Appen gjør det samme når den sender (clampFuture i src/db/merge.ts),
-- og når telefonen med feil klokke henter raden igjen, får den den kappede tiden.
-- Klokker som går bak kan ikke rettes på samme måte; de taper bare mot nyere endringer, som før.
-- Trygt å kjøre flere ganger.

create or replace function public.clamp_updated_at()
returns trigger language plpgsql as $$
begin
  if new.updated_at > now() + interval '5 minutes' then
    new.updated_at := now() + interval '5 minutes';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['exercises', 'routines', 'routine_exercises', 'workouts', 'workout_exercises', 'sets', 'profiles', 'bodyweights'] loop
    execute format('drop trigger if exists clamp_updated_at_%1$s on public.%1$I', t);
    execute format('create trigger clamp_updated_at_%1$s before insert or update on public.%1$I
                    for each row execute function public.clamp_updated_at()', t);
  end loop;
end $$;

-- ============================================================
-- 019_board_aggregates.sql
-- ============================================================

-- RepGrade 1.4: ledertavlene tåler mange brukere.
--
-- «Flest økter» og «Fremgang» talte før økter og slo opp poeng for hver profil, før LIMIT. Nå leser de små
-- månedstabeller som holdes oppdatert av triggere:
--   activity_months (bruker, måned): antall delte økter og volum
--   score_months    (bruker, måned): poeng ved månedens start (før første endring) og siste poeng i måneden
-- Månedene er UTC-måneder. Appen ber om «denne måneden» fra lokal midnatt (f.eks. 23.00 UTC dagen før i Norge),
-- så tavla bruker månedens tall og retter for de få timene imellom. For andre tidspunkter brukes den gamle måten.
-- Bygger på 015 (score_history). Trygt å kjøre flere ganger.

create table if not exists public.activity_months (
  user_id uuid not null references auth.users(id) on delete cascade,
  month date not null,
  workouts integer not null default 0,
  volume numeric not null default 0,
  primary key (month, user_id)
);
alter table public.activity_months enable row level security;
revoke all on public.activity_months from public, anon, authenticated;

create table if not exists public.score_months (
  user_id uuid not null references auth.users(id) on delete cascade,
  month date not null,
  start_score numeric,
  end_score numeric,
  primary key (month, user_id)
);
alter table public.score_months enable row level security;
revoke all on public.score_months from public, anon, authenticated;

create or replace function public.utc_month(t timestamptz)
returns date language sql immutable set search_path = '' as $$
  select (date_trunc('month', t at time zone 'UTC'))::date;
$$;

create or replace function public.activity_volume(d jsonb)
returns numeric language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(d -> 'volume_kg') = 'number' then (d ->> 'volume_kg')::numeric else 0 end;
$$;

-- ---------- Økter per måned ----------
create or replace function public.track_activity_months()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    update public.activity_months set workouts = workouts - 1, volume = volume - public.activity_volume(old.data)
    where user_id = old.user_id and month = public.utc_month(old.started_at);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    insert into public.activity_months (user_id, month, workouts, volume)
    values (new.user_id, public.utc_month(new.started_at), 1, public.activity_volume(new.data))
    on conflict (month, user_id) do update set workouts = public.activity_months.workouts + 1, volume = public.activity_months.volume + excluded.volume;
  end if;
  return null;
end $$;
drop trigger if exists activities_months on public.activities;
create trigger activities_months after insert or update or delete on public.activities
  for each row execute function public.track_activity_months();

-- ---------- Poeng per måned (i tillegg til score_history fra 015) ----------
create or replace function public.record_score()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.score is not null and (tg_op = 'INSERT' or new.score is distinct from old.score) then
    insert into public.score_history (user_id, at, score) values (new.user_id, clock_timestamp(), new.score) on conflict do nothing;
    -- Første endring i måneden: poenget før endringen er startpunktet (eller det nye, om det ikke fantes noe før).
    insert into public.score_months (user_id, month, start_score, end_score)
    values (new.user_id, public.utc_month(now()), case when tg_op = 'UPDATE' then coalesce(old.score, new.score) else new.score end, new.score)
    on conflict (month, user_id) do update set end_score = excluded.end_score;
  end if;
  return null;
end $$;

-- ---------- Bygg tabellene fra det som finnes (øktene telles alltid på nytt, så de aldri kommer ut av takt) ----------
do $$
begin
  delete from public.activity_months;
  insert into public.activity_months (user_id, month, workouts, volume)
  select a.user_id, public.utc_month(a.started_at), count(*), sum(public.activity_volume(a.data))
  from public.activities a group by 1, 2;

  -- Poengmånedene bygges bare der de mangler: triggeren vet poenget før endringen, som historikken ikke alltid har.
  insert into public.score_months (user_id, month, start_score, end_score)
  select h.user_id, h.m,
    coalesce((select p.score from public.score_history p where p.user_id = h.user_id and p.at < h.m order by p.at desc limit 1), h.first_score),
    h.last_score
  from (
    select distinct on (user_id, public.utc_month(at)) user_id, public.utc_month(at) as m,
      first_value(score) over w as first_score, last_value(score) over w as last_score
    from public.score_history
    window w as (partition by user_id, public.utc_month(at) order by at rows between unbounded preceding and unbounded following)
  ) h
  on conflict (month, user_id) do nothing;
end $$;

-- ---------- Tavlene ----------
create or replace function public.leaderboard(board text, scope text default 'all', exercise text default null,
                                              since timestamptz default date_trunc('month', now()), lim integer default 50)
returns table (rank bigint, user_id uuid, handle text, display_name text, color text, tier_index smallint, value numeric)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  -- Nærmeste UTC-månedsstart; «justert» når `since` er innen 14 timer fra den (lokal midnatt den 1.).
  m timestamptz := (public.utc_month(since + interval '14 hours'))::timestamp at time zone 'UTC';
  aligned boolean := abs(extract(epoch from since - m)) <= 14 * 3600;
begin
  if not exists (select 1 from public.social_profiles where user_id = me and active and visibility >= 2) then
    raise exception 'ledertavler krever nivå 2 eller 3';
  end if;
  return query
  with pool as (
    select p.* from public.social_profiles p
    where p.active and p.visibility >= 2 and not public.is_blocked(me, p.user_id)
      and (scope = 'all' or p.user_id = me
           or (scope = 'tier' and p.tier_index = (select mine.tier_index from public.social_profiles mine where mine.user_id = me))
           or (scope = 'following' and exists (select 1 from public.follows f where f.follower = me and f.followee = p.user_id and f.status = 'accepted')))
  ),
  -- Økter: månedstallet, pluss/minus øktene mellom `since` og UTC-månedsstarten
  wk as (select am.user_id, am.workouts from public.activity_months am where board = 'workouts' and aligned and am.month = m::date),
  corr as (
    select a.user_id, (case when since < m then 1 else -1 end) * count(*) as c
    from public.activities a
    where board = 'workouts' and aligned and a.started_at >= least(since, m) and a.started_at < greatest(since, m)
    group by a.user_id
  ),
  raw as (select a.user_id, count(*) as n from public.activities a where board = 'workouts' and not aligned and a.started_at >= since group by a.user_id),
  sm as (select s.user_id, s.start_score from public.score_months s where board = 'gain' and aligned and s.month = m::date),
  scored as (
    select p.user_id, p.handle, p.display_name, p.color, p.tier_index,
      case board
        when 'level' then p.score
        when 'lift' then (p.lift_scores ->> exercise)::numeric
        when 'workouts' then
          case when aligned then coalesce(wk.workouts, 0) + coalesce(corr.c, 0) else coalesce(raw.n, 0) end::numeric
        when 'gain' then
          case when aligned then p.score - sm.start_score
          else p.score - coalesce(
            (select h.score from public.score_history h where h.user_id = p.user_id and h.at < since order by h.at desc limit 1),
            (select h.score from public.score_history h where h.user_id = p.user_id and h.at >= since order by h.at asc limit 1)) end
      end as v
    from pool p
    left join wk on wk.user_id = p.user_id
    left join corr on corr.user_id = p.user_id
    left join raw on raw.user_id = p.user_id
    left join sm on sm.user_id = p.user_id
  )
  select rank() over (order by s.v desc), s.user_id, s.handle, s.display_name, s.color, s.tier_index, round(s.v, 1)
  from scored s where s.v is not null and s.v > 0
  order by s.v desc, s.display_name
  limit least(greatest(lim, 1), 200);
end $$;

-- Månedens merker: alltid hele UTC-måneder
create or replace function public.board_values(board text, since timestamptz, until timestamptz)
returns table (user_id uuid, tier_index smallint, value numeric)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.tier_index,
    case board
      when 'level' then p.score
      when 'workouts' then coalesce((select am.workouts from public.activity_months am where am.user_id = p.user_id and am.month = public.utc_month(since)), 0)::numeric
      -- Fremgang i måneden: siste poeng i måneden minus poenget før første endring
      when 'gain' then (select s.end_score - s.start_score from public.score_months s where s.user_id = p.user_id and s.month = public.utc_month(since))
    end
  from public.social_profiles p
  where p.active and p.visibility >= 2 and p.tier_index is not null;
$$;

do $$
declare f text;
begin
  foreach f in array array['utc_month(timestamptz)', 'activity_volume(jsonb)', 'track_activity_months()', 'record_score()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  execute 'revoke all on function public.board_values(text, timestamptz, timestamptz) from public, anon, authenticated';
  execute 'grant execute on function public.leaderboard(text, text, text, timestamptz, integer) to authenticated';
end $$;

-- ============================================================
-- 020_routine_folder.sql
-- ============================================================

-- RepGrade 2.0: mapper for rutiner. Mappen er bare et navn på rutinen (null = ingen mappe).
-- Routine folders: a plain folder name on each routine (null = no folder). Safe to run more than once.
alter table public.routines add column if not exists folder text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'routines_folder_length') then
    alter table public.routines add constraint routines_folder_length check (folder is null or char_length(folder) between 1 and 40);
  end if;
end $$;

-- ============================================================
-- 021_food_entries.sql
-- ============================================================

-- RepGrade 2.0: kaloridagbok. Hver rad er én matvare spist på en dag (lokal dato, «YYYY-MM-DD»).
-- Kosthold regnes som helseopplysninger: appen sender radene bare når brukeren har gitt samtykke
-- (samme samtykke som kroppsvekt), og sletter dem her når samtykket trekkes.
-- Food log: one row per food eaten on a local date. Synced only with health consent. Safe to run more than once.

create table if not exists public.food_entries (
  id text not null check (char_length(id) between 1 and 64),
  user_id uuid not null references auth.users on delete cascade,
  date date not null,
  meal text not null default 'snack' check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  name text not null check (char_length(name) between 1 and 80),
  kcal numeric not null check (kcal >= 0 and kcal <= 20000),
  protein numeric check (protein is null or (protein >= 0 and protein <= 2000)),
  carbs numeric check (carbs is null or (carbs >= 0 and carbs <= 2000)),
  fat numeric check (fat is null or (fat >= 0 and fat <= 2000)),
  updated_at timestamptz not null,
  deleted smallint not null default 0,
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

drop trigger if exists touch_food_entries on public.food_entries;
create trigger touch_food_entries before insert or update on public.food_entries
  for each row execute function public.touch_server_updated_at();
drop trigger if exists clamp_updated_at_food_entries on public.food_entries;
create trigger clamp_updated_at_food_entries before insert or update on public.food_entries
  for each row execute function public.clamp_updated_at();

alter table public.food_entries enable row level security;
drop policy if exists "own rows" on public.food_entries;
create policy "own rows" on public.food_entries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create index if not exists food_entries_pull_idx on public.food_entries (user_id, server_updated_at, id);

grant select, insert, update, delete on public.food_entries to authenticated;
revoke all on public.food_entries from anon;

-- ============================================================
-- 022_incline_routine_notes.sql
-- ============================================================

-- RepGrade 2.2: benkevinkel per øvelse i økta, og notat per øvelse i rutinen.
-- Incline (degrees) per exercise in a workout, and a note per exercise in a routine. Safe to run more than once.
alter table public.workout_exercises add column if not exists incline smallint;
alter table public.routine_exercises add column if not exists notes text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'workout_exercises_incline_range') then
    alter table public.workout_exercises add constraint workout_exercises_incline_range check (incline is null or incline between -90 and 90);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'routine_exercises_notes_length') then
    alter table public.routine_exercises add constraint routine_exercises_notes_length check (notes is null or char_length(notes) <= 200);
  end if;
end $$;

-- ============================================================
-- 023_sport_stats.sql
-- ============================================================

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

-- ============================================================
-- 024_workout_photos.sql
-- ============================================================

-- RepGrade 2.3: forsidebilder for økter i feeden (Supabase Storage).
-- Bildet ligger i den private bøtta «workout-photos» som <bruker-id>/<økt-id>.jpg.
-- Eieren laster opp, bytter og sletter egne bilder. Andre kan se et bilde bare når de kan se økta i feeden
-- (samme regel som activities: can_see). Slettes økta fra feeden, blir bildet usynlig for andre.
-- Appen sender bilder først etter at denne er kjørt; før det deles øktene uten bilde.
-- Trygt å kjøre flere ganger.
-- Workout cover photos: owners write their own folder; others read only when they can see the activity.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('workout-photos', 'workout-photos', false, 3145728, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

/* Kan innlogget bruker se bildet «<eier>/<økt-id>.jpg»? Eieren alltid; andre når økta er delt og synlig for dem. */
create or replace function public.workout_photo_visible(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.activities a
    where a.user_id::text = split_part(object_name, '/', 1)
      and a.id = regexp_replace(split_part(object_name, '/', 2), '\.jpg$', '')
      and public.can_see((select auth.uid()), a.user_id)
  );
$$;
revoke all on function public.workout_photo_visible(text) from public;
grant execute on function public.workout_photo_visible(text) to authenticated;

/* Navnet må være «<egen id>/<økt-id>.jpg», uten flere mapper. */
create or replace function public.own_photo_path(object_name text)
returns boolean language sql stable set search_path = '' as $$
  select object_name ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,64}\.jpg$'
     and split_part(object_name, '/', 1) = (select auth.uid())::text;
$$;
grant execute on function public.own_photo_path(text) to authenticated;

drop policy if exists "forsidebilder: se" on storage.objects;
create policy "forsidebilder: se" on storage.objects for select to authenticated
  using (bucket_id = 'workout-photos' and (public.own_photo_path(name) or public.workout_photo_visible(name)));
drop policy if exists "forsidebilder: last opp" on storage.objects;
create policy "forsidebilder: last opp" on storage.objects for insert to authenticated
  with check (bucket_id = 'workout-photos' and public.own_photo_path(name));
drop policy if exists "forsidebilder: bytt" on storage.objects;
create policy "forsidebilder: bytt" on storage.objects for update to authenticated
  using (bucket_id = 'workout-photos' and public.own_photo_path(name))
  with check (bucket_id = 'workout-photos' and public.own_photo_path(name));
drop policy if exists "forsidebilder: slett" on storage.objects;
create policy "forsidebilder: slett" on storage.objects for delete to authenticated
  using (bucket_id = 'workout-photos' and public.own_photo_path(name));

-- ============================================================
-- 025_lock_trigger_functions.sql
-- ============================================================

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

-- ============================================================
-- 026_ai_settings.sql
-- ============================================================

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

-- ============================================================
-- 027_social_bans.sql
-- ============================================================

-- RepGrade 2.5: utestengt fra Sosialt. En utestengt bruker kan fortsatt logge trening, men kan ikke
-- publisere, reagere, følge, utfordre eller endre den sosiale profilen, og er skjult for alle andre
-- (og ser ingen andre) så lenge utestengingen varer. Settes av administrator med SQL, f.eks.:
--   insert into public.social_bans (user_id, reason, until) values ('<id>', 'Trakassering i kommentarer', now() + interval '7 days');
--   until = null betyr permanent. Opphev: delete from public.social_bans where user_id = '<id>';
-- Banned from Social: training still works; no social writes; hidden from and blind to others. Safe to run again.

create table if not exists public.social_bans (
  user_id uuid primary key references auth.users on delete cascade,
  reason text not null check (char_length(reason) between 1 and 300),
  until timestamptz,
  created_at timestamptz not null default now()
);
alter table public.social_bans enable row level security;
drop policy if exists "own ban: read" on public.social_bans;
create policy "own ban: read" on public.social_bans for select to authenticated using (user_id = (select auth.uid()));
-- Bare lesing for appen. Utestenging settes av administrator. Read-only for the app.
revoke all on public.social_bans from anon, authenticated;
grant select on public.social_bans to authenticated;

/* Er brukeren utestengt fra Sosialt akkurat nå? Is the user banned from Social right now? */
create or replace function public.is_banned(u uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select u is not null and exists (
    select 1 from public.social_bans b where b.user_id = u and (b.until is null or b.until > now())
  );
$$;
revoke all on function public.is_banned(uuid) from public, anon;
grant execute on function public.is_banned(uuid) to authenticated;

/*
 * Skjuling: en utestengt bruker regnes som blokkert av alle andre (og blokkerer alle andre). is_blocked brukes
 * av can_see, feed, søk, forslag, profiler og ledertavler, så dette skjuler brukeren overalt i Sosialt.
 * Hidden: a banned user counts as blocked by everyone; is_blocked is used everywhere in Social.
 */
create or replace function public.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a))
      or (a is distinct from b and (public.is_banned(a) or public.is_banned(b)));
$$;

/*
 * Ingen sosiale endringer fra en utestengt bruker, uansett vei (også via funksjonene som hopper over RLS).
 * Unntak: «active» på den sosiale profilen, som følger treningsprofilen (sync_social_active), så synken av
 * treningen ikke stopper. Sletting av egne økter i feeden er lov.
 * No social writes from a banned user, whichever way; the profile's "active" flag is the one exception.
 */
create or replace function public.refuse_social_when_banned()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null or not public.is_banned(uid) then
    return new;
  end if;
  if tg_table_name = 'social_profiles' and tg_op = 'UPDATE'
     and (to_jsonb(new) - 'active' - 'updated_at') = (to_jsonb(old) - 'active' - 'updated_at') then
    return new;
  end if;
  raise exception 'social_banned: Sosialt er stengt for denne kontoen' using errcode = 'P0001';
end $$;
revoke all on function public.refuse_social_when_banned() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['activities', 'reactions', 'follows', 'challenges', 'challenge_members', 'social_profiles'] loop
    execute format('drop trigger if exists refuse_when_banned on public.%I', t);
    execute format('create trigger refuse_when_banned before insert or update on public.%I for each row execute function public.refuse_social_when_banned()', t);
  end loop;
end $$;

-- Forsidebilder: ingen nye bilder fra en utestengt bruker. No new cover photos while banned.
drop policy if exists "forsidebilder: last opp" on storage.objects;
create policy "forsidebilder: last opp" on storage.objects for insert to authenticated
  with check (bucket_id = 'workout-photos' and public.own_photo_path(name) and not public.is_banned((select auth.uid())));

-- ============================================================
-- 028_support.sql
-- ============================================================

-- RepGrade 2.7: «Støtt RepGrade». Appen viser hvor mye av driften denne måneden som er dekket av frivillige
-- gaver via Ko-fi. Ko-fi sender hver betaling til Edge Function «kofi-webhook», som kaller record_kofi_payment.
-- Vi lagrer bare beløp, valuta, tidspunkt og Ko-fi sin transaksjons-id (så samme betaling ikke telles to ganger),
-- aldri navn, e-post eller melding. Appen leser bare summene for måneden (support_status).
-- Eieren setter kostnadene og Ko-fi-lenken med SQL (Supabase → SQL Editor):
--   update public.support_settings set monthly_costs_nok = 300, kofi_url = 'https://ko-fi.com/repgrade';
-- Til kofi_url er satt, viser appen ingenting.
-- Voluntary Ko-fi support: only amount, currency, time and Ko-fi's transaction id are stored, never names,
-- emails or messages. The app reads only this month's totals. Safe to run again.

create table if not exists public.support_settings (
  id boolean primary key default true check (id),
  monthly_costs_nok numeric(10, 2) not null default 0 check (monthly_costs_nok >= 0),
  kofi_url text check (kofi_url is null or kofi_url ~ '^https://ko-fi\.com/[A-Za-z0-9_]+/?$'),
  updated_at timestamptz not null default now()
);
insert into public.support_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.support_payments (
  kofi_transaction_id text primary key check (char_length(kofi_transaction_id) between 1 and 100),
  received_at timestamptz not null,
  amount numeric(10, 2) not null check (amount > 0 and amount < 100000),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  amount_nok numeric(10, 2) not null check (amount_nok >= 0),
  -- Fast månedlig støtte (Ko-fi «Subscription») eller en enkelt gave. Monthly membership or a one-off gift.
  monthly boolean not null default false
);
create index if not exists support_payments_received on public.support_payments (received_at);

-- Ingen tilgang for appen direkte; bare gjennom funksjonene under. No direct access for the app.
alter table public.support_settings enable row level security;
alter table public.support_payments enable row level security;
revoke all on public.support_settings from anon, authenticated;
revoke all on public.support_payments from anon, authenticated;

/* Måneden (norsk tid) et tidspunkt hører til. The month (Oslo time) a moment belongs to. */
create or replace function public.support_month(t timestamptz)
returns date language sql immutable set search_path = '' as $$
  select date_trunc('month', t at time zone 'Europe/Oslo')::date;
$$;

/*
 * Summene for denne måneden, til baren i appen. Bare tall, ingen personer.
 * This month's totals for the app's bar. Numbers only.
 */
create or replace function public.support_status()
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'month', public.support_month(now()),
    'costs_nok', s.monthly_costs_nok,
    'income_nok', coalesce((
      select sum(p.amount_nok) from public.support_payments p
      where public.support_month(p.received_at) = public.support_month(now())
    ), 0),
    'supporters', (
      select count(*) from public.support_payments p
      where public.support_month(p.received_at) = public.support_month(now())
    ),
    'kofi_url', s.kofi_url,
    'updated_at', greatest(s.updated_at, (select max(p.received_at) from public.support_payments p))
  )
  from public.support_settings s
  where s.id;
$$;
revoke all on function public.support_status() from public;
grant execute on function public.support_status() to anon, authenticated;

/*
 * Lagrer én betaling fra Ko-fi. Bare Edge Function-en (service_role) kan kalle den. Samme transaksjons-id
 * to ganger (Ko-fi prøver på nytt) telles én gang. Svarer true når betalingen er ny.
 * Stores one Ko-fi payment; service_role only; repeats of the same transaction are ignored.
 */
create or replace function public.record_kofi_payment(
  p_transaction_id text,
  p_received_at timestamptz,
  p_amount numeric,
  p_currency text,
  p_amount_nok numeric,
  p_monthly boolean
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  insert into public.support_payments (kofi_transaction_id, received_at, amount, currency, amount_nok, monthly)
  values (p_transaction_id, least(coalesce(p_received_at, now()), now()), p_amount, upper(p_currency), p_amount_nok, coalesce(p_monthly, false))
  on conflict (kofi_transaction_id) do nothing;
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.record_kofi_payment(text, timestamptz, numeric, text, numeric, boolean) from public, anon, authenticated;
grant execute on function public.record_kofi_payment(text, timestamptz, numeric, text, numeric, boolean) to service_role;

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

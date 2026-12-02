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

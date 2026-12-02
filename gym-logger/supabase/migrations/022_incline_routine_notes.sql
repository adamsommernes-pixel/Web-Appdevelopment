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

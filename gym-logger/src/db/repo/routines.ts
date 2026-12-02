import { db, uuid } from '../dexie';
import type { Routine, RoutineExercise, Goal } from '../types';
import { TEMPLATES } from '../templates';
import { programById, recommendedProgramId, schemeFor } from '../programs';
import { kindOf } from '../../lib/kinds';
import { t } from '../../i18n';
import { touched, alive, softDelete } from './shared';
import type { Removed } from './shared';
import { workoutExercises, setsForWorkout } from './workouts';

// ---------- Rutiner ----------

export async function routineItems(routineId: string): Promise<RoutineExercise[]> {
  const rows = alive(await db.routine_exercises.where('routine_id').equals(routineId).toArray());
  return rows.sort((a, b) => a.position - b.position);
}

export interface RoutineDraftItem {
  id?: string;
  exercise_id: string;
  target_sets: number;
  target_reps: number;
  rest_seconds: number;
  /** Notat for øvelsen i rutinen. Mangler = behold notatet øvelsen hadde i rutinen fra før. */
  notes?: string;
}

/** Alle rutiner i brukerens rekkefølge. */
export async function sortedRoutines(): Promise<Routine[]> {
  const list = alive(await db.routines.toArray());
  return list.sort((a, b) => (a.position ?? 1e9) - (b.position ?? 1e9) || a.name.localeCompare(b.name, 'nb'));
}

export const FOLDER_MAX = 40;

/** Rydder et mappenavn: trimmes og kortes ned. Tomt blir null (ingen mappe). */
export function cleanFolder(name: string | null | undefined): string | null {
  const s = (name ?? '').replace(/\s+/g, ' ').trim().slice(0, FOLDER_MAX).trim();
  return s || null;
}

/** Mappene i bruk, i den rekkefølgen de først dukker opp i rutinelista. */
export function folderNames(routines: Pick<Routine, 'folder'>[]): string[] {
  return [...new Set(routines.map((r) => r.folder).filter((f): f is string => !!f))];
}

/** Legger en rutine i en mappe (null = ut av mappen). */
export async function setRoutineFolder(id: string, folder: string | null): Promise<void> {
  const r = await db.routines.get(id);
  if (!r) return;
  const next = cleanFolder(folder);
  if ((r.folder ?? null) !== next) await db.routines.put(touched({ ...r, folder: next }));
}

/** Gir mappen et nytt navn. Finnes navnet fra før, slås mappene sammen. */
export async function renameFolder(from: string, to: string): Promise<void> {
  const next = cleanFolder(to);
  if (!next || next === from) return;
  await db.transaction('rw', db.routines, async () => {
    for (const r of alive(await db.routines.toArray())) if (r.folder === from) await db.routines.put(touched({ ...r, folder: next }));
  });
}

/** Fjerner mappen. Rutinene i den beholdes, uten mappe. */
export async function deleteFolder(name: string): Promise<void> {
  await db.transaction('rw', db.routines, async () => {
    for (const r of alive(await db.routines.toArray())) if (r.folder === name) await db.routines.put(touched({ ...r, folder: null }));
  });
}

/** Sletter mappen og alle rutinene i den. Gir det som ble slettet, så det kan angres med `restore`. */
export async function deleteFolderWithRoutines(name: string): Promise<Removed> {
  return db.transaction('rw', db.routines, db.routine_exercises, async () => {
    const inFolder = alive(await db.routines.toArray()).filter((r) => r.folder === name);
    const items = (await db.routine_exercises.toArray()).filter((x) => inFolder.some((r) => r.id === x.routine_id));
    return {
      routines: await softDelete('routines', inFolder),
      routine_exercises: await softDelete('routine_exercises', items),
    };
  });
}

/**
 * Ny rekkefølge for en gruppe rutiner (f.eks. én mappe), etter dra-og-slipp. Rutinene beholder plassene
 * gruppen har i hele lista; bare rekkefølgen innad endres. New order within a group, keeping its slots.
 */
export async function reorderRoutines(ids: string[]): Promise<void> {
  const list = await sortedRoutines();
  const wanted = ids.filter((id) => list.some((r) => r.id === id));
  const slots = list.map((r, i) => (wanted.includes(r.id) ? i : -1)).filter((i) => i >= 0);
  if (slots.length !== wanted.length) return;
  const byId = new Map(list.map((r) => [r.id, r]));
  slots.forEach((slot, k) => (list[slot] = byId.get(wanted[k])!));
  await db.transaction('rw', db.routines, async () => {
    for (const [pos, r] of list.entries()) if (r.position !== pos) await db.routines.put(touched({ ...r, position: pos }));
  });
}

/**
 * Flytter en rutine ett steg opp (-1) eller ned (1), forbi neste rutine i samme mappe.
 * Gir alle rutinene faste plasser.
 */
export async function moveRoutine(id: string, dir: -1 | 1): Promise<void> {
  const list = await sortedRoutines();
  const i = list.findIndex((r) => r.id === id);
  if (i < 0) return;
  const folder = list[i].folder ?? null;
  let j = i + dir;
  while (j >= 0 && j < list.length && (list[j].folder ?? null) !== folder) j += dir;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await db.transaction('rw', db.routines, async () => {
    for (const [pos, r] of list.entries()) if (r.position !== pos) await db.routines.put(touched({ ...r, position: pos }));
  });
}

export async function saveRoutine(
  routine: { id?: string; name: string; notes: string; source?: string | null; folder?: string | null },
  items: RoutineDraftItem[],
): Promise<string> {
  const id = routine.id ?? uuid();
  await db.transaction('rw', db.routines, db.routine_exercises, async () => {
    const prev = await db.routines.get(id);
    // Nye rutiner legges bakerst i rekkefølgen.
    const position = prev?.position ?? (prev ? null : Math.max(-1, ...alive(await db.routines.toArray()).map((r) => r.position ?? -1)) + 1);
    await db.routines.put(
      // Lagres rutinen uten source (f.eks. fra redigering), blir den brukerens egen.
      touched<Routine>({
        ...(prev ?? { deleted: 0 }),
        id,
        name: routine.name,
        notes: routine.notes,
        source: routine.source ?? null,
        // Mappen beholdes ved redigering (fra prev), med mindre en ny er oppgitt.
        ...(routine.folder !== undefined ? { folder: cleanFolder(routine.folder) } : {}),
        position,
        updated_at: '',
        dirty: 1,
      }),
    );
    const old = await routineItems(id);
    const keep = new Set(items.map((i) => i.id).filter(Boolean));
    await db.routine_exercises.bulkPut(old.filter((o) => !keep.has(o.id)).map((o) => touched({ ...o, deleted: 1 as const })));
    // Notater følger øvelsen når rutinen bygges på nytt (f.eks. «Oppdater rutinen» etter en økt).
    const oldNotes = new Map(old.filter((o) => o.notes?.trim()).map((o) => [o.exercise_id, o.notes!]));
    await db.routine_exercises.bulkPut(
      items.map((item, position) => {
        const notes = (item.notes ?? oldNotes.get(item.exercise_id) ?? '').trim().slice(0, 200);
        const prevItem = item.id ? old.find((o) => o.id === item.id) : undefined;
        return touched<RoutineExercise>({
          id: item.id ?? uuid(),
          routine_id: id,
          exercise_id: item.exercise_id,
          position,
          target_sets: item.target_sets,
          target_reps: item.target_reps,
          rest_seconds: item.rest_seconds,
          // Bare med når det finnes et notat (eller fantes), så rader uten notat er som før.
          ...(notes || prevItem?.notes ? { notes } : {}),
          deleted: 0,
          updated_at: '',
          dirty: 1,
        });
      }),
    );
  });
  return id;
}

export async function deleteRoutine(id: string): Promise<Removed> {
  return db.transaction('rw', db.routines, db.routine_exercises, async () => {
    const r = await db.routines.get(id);
    return {
      routines: r ? await softDelete('routines', [r]) : [],
      routine_exercises: await softDelete('routine_exercises', await db.routine_exercises.where('routine_id').equals(id).toArray()),
    };
  });
}

/**
 * Rutinepunkter ut fra en økt. Med `onlyDone` telles bare fullførte arbeidssett (ferdig økt),
 * ellers alle planlagte arbeidssett (økt som pågår). Mål-reps beholdes fra rutinen når de finnes.
 */
async function itemsFromWorkout(workoutId: string, onlyDone: boolean): Promise<RoutineDraftItem[]> {
  const sets = await setsForWorkout(workoutId);
  return (await workoutExercises(workoutId))
    .map((we) => {
      const work = sets.filter((s) => s.workout_exercise_id === we.id && s.set_type !== 'warmup' && (!onlyDone || s.completed_at));
      return {
        exercise_id: we.exercise_id,
        target_sets: work.length,
        target_reps: we.target_reps ?? work[0]?.reps ?? 8,
        rest_seconds: we.rest_seconds,
      };
    })
    .filter((i) => i.target_sets > 0);
}

/** Lager en rutine av en ferdig økt. */
export async function routineFromWorkout(workoutId: string): Promise<string> {
  const w = await db.workouts.get(workoutId);
  return saveRoutine({ name: w?.name ?? t('Ny rutine', 'New routine'), notes: '' }, await itemsFromWorkout(workoutId, true));
}

/**
 * Er økta (startet fra en rutine) annerledes enn rutinen: andre øvelser, annen rekkefølge
 * eller annet antall sets? Brukes til å tilby «Oppdater rutinen» når økta avsluttes.
 */
export async function routineChanges(workoutId: string): Promise<{ routineId: string; routineName: string } | null> {
  const w = await db.workouts.get(workoutId);
  if (!w?.routine_id) return null;
  const routine = await db.routines.get(w.routine_id);
  if (!routine || routine.deleted) return null;
  const planned = await itemsFromWorkout(workoutId, false);
  const current = await routineItems(routine.id);
  const sig = (xs: { exercise_id: string; target_sets: number }[]) => xs.map((x) => `${x.exercise_id}:${x.target_sets}`).join('|');
  return sig(planned) === sig(current) ? null : { routineId: routine.id, routineName: routine.name };
}

/** Skriver øktas øvelser og antall sets tilbake til rutinen den ble startet fra. */
export async function updateRoutineFromWorkout(workoutId: string): Promise<void> {
  const w = await db.workouts.get(workoutId);
  const routine = w?.routine_id ? await db.routines.get(w.routine_id) : undefined;
  if (!routine) return;
  const items = await itemsFromWorkout(workoutId, true);
  if (items.length) await saveRoutine({ id: routine.id, name: routine.name, notes: routine.notes }, items);
}

/** Lager en kopi av en rutine og returnerer id-en til kopien. */
export async function duplicateRoutine(id: string): Promise<string> {
  const r = await db.routines.get(id);
  const items = (await routineItems(id)).map(({ exercise_id, target_sets, target_reps, rest_seconds }) => ({
    exercise_id,
    target_sets,
    target_reps,
    rest_seconds,
  }));
  return saveRoutine(
    { name: `${r?.name ?? t('Rutine', 'Routine')} ${t('(kopi)', '(copy)')}`, notes: r?.notes ?? '', folder: r?.folder ?? null },
    items,
  );
}

// ---------- Startrutiner ----------

/** Lager ferdige rutiner tilpasset mål og antall økter per uke. */
/** KV-nøkkel: brukeren har sett/valgt de nye programmene (skjuler banneret på Hjem). */
export const PROGRAMS_SEEN_KEY = 'programs-v2-seen';

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Rutiner som trygt kan erstattes av et nytt program: rutiner fra programbiblioteket som ikke er
 * endret, og gamle startrutiner (laget før programbiblioteket) med uendrede øvelser. Egne rutiner aldri.
 */
export async function replaceableRoutines(): Promise<Routine[]> {
  const routines = alive(await db.routines.toArray());
  const legacy = Object.values(TEMPLATES)
    .flat()
    .map((tpl) => tpl.exercises.map(([id]) => id));
  const out: Routine[] = [];
  for (const r of routines) {
    if (r.source?.startsWith('program:')) {
      out.push(r);
      continue;
    }
    if (r.source === undefined) {
      const ids = (await routineItems(r.id)).map((i) => i.exercise_id);
      if (legacy.some((l) => sameList(l, ids))) out.push(r);
    }
  }
  return out;
}

/**
 * Lager rutinene i et program. «replace» sletter først rutinene fra `replaceableRoutines`
 * (egne rutiner beholdes alltid). Returnerer antall nye rutiner.
 */
export async function applyProgram(programId: string, goal: Goal, mode: 'add' | 'replace' = 'add'): Promise<number> {
  const program = programById(programId);
  if (!program) return 0;
  if (mode === 'replace') for (const r of await replaceableRoutines()) await deleteRoutine(r.id);
  const scheme = schemeFor(goal);
  for (const r of program.routines) {
    await saveRoutine(
      { name: r.name, notes: '', source: `program:${program.id}`, folder: program.name },
      r.exercises.map(([exercise_id, accessory]) => ({
        exercise_id,
        target_sets: accessory ? 3 : scheme.sets,
        // Tidsøvelser (planke) har mål i sekunder, ikke reps.
        target_reps: kindOf(exercise_id) === 'time' ? 45 : accessory ? Math.max(scheme.reps, 10) : scheme.reps,
        rest_seconds: accessory ? Math.min(scheme.rest, 90) : scheme.rest,
      })),
    );
  }
  await db.kv.put({ key: PROGRAMS_SEEN_KEY, value: new Date().toISOString() });
  return program.routines.length;
}

/** Startrutiner ved oppstart: det anbefalte programmet for antall dager. */
export async function createStarterRoutines(goal: Goal, perWeek: number): Promise<number> {
  return applyProgram(recommendedProgramId(perWeek, 'beginner', goal), goal);
}

/**
 * Rutinen som står for tur: den neste i brukerens rekkefølge etter rutinen fra forrige økt
 * (og den første hvis ingen er brukt ennå). Starter på nytt fra toppen etter den siste.
 */
export async function nextRoutine(): Promise<Routine | undefined> {
  const routines = await sortedRoutines();
  if (!routines.length) return undefined;
  const last = (await db.workouts.toArray())
    .filter((w) => !w.deleted && w.routine_id && routines.some((r) => r.id === w.routine_id))
    .sort((a, b) => (a.started_at < b.started_at ? 1 : -1))[0];
  if (!last) return routines[0];
  const i = routines.findIndex((r) => r.id === last.routine_id);
  return routines[(i + 1) % routines.length];
}

import { clampIncline } from '../../lib/incline';
import { db, now, uuid } from '../dexie';
import { kindOf } from '../../lib/kinds';
import { referenceKg } from '../../lib/weightCheck';
import type { RoutineExercise, Workout, WorkoutExercise, WorkoutSet } from '../types';
import { getSetting } from '../../lib/settings';
import { defaultWorkoutName } from '../../lib/format';
import { touched, alive, softDelete } from './shared';
import type { Removed } from './shared';
import { routineItems } from './routines';

// ---------- Oppslag ----------

export async function getActiveWorkout(): Promise<Workout | undefined> {
  const open = await db.workouts.filter((w) => !w.deleted && w.ended_at === null).toArray();
  return open.sort((a, b) => (a.started_at < b.started_at ? 1 : -1))[0];
}

export async function workoutExercises(workoutId: string): Promise<WorkoutExercise[]> {
  const rows = alive(await db.workout_exercises.where('workout_id').equals(workoutId).toArray());
  return rows.sort((a, b) => a.position - b.position);
}

export async function setsForWorkout(workoutId: string): Promise<WorkoutSet[]> {
  return alive(await db.sets.where('workout_id').equals(workoutId).toArray());
}

/** Fullførte sets fra forrige ferdige økt med denne øvelsen. */
export async function lastPerformance(exerciseId: string, excludeWorkoutId?: string): Promise<WorkoutSet[]> {
  const sets = alive(await db.sets.where('exercise_id').equals(exerciseId).toArray()).filter(
    (s) => s.completed_at && s.workout_id !== excludeWorkoutId,
  );
  if (!sets.length) return [];
  const workoutIds = [...new Set(sets.map((s) => s.workout_id))];
  const workouts = alive((await db.workouts.bulkGet(workoutIds)).filter(Boolean) as Workout[]).filter((w) => w.ended_at);
  const latest = workouts.sort((a, b) => (a.started_at < b.started_at ? 1 : -1))[0];
  if (!latest) return [];
  return sets.filter((s) => s.workout_id === latest.id).sort((a, b) => a.position - b.position);
}

/**
 * Beste beregnede 1RM for øvelsen fra andre økter (fullførte arbeidssett), til vektvakta.
 * Best estimated 1RM for the exercise from other workouts, for the weight guard. 0 when new.
 */
export async function weightReference(exerciseId: string, excludeWorkoutId?: string): Promise<number> {
  const sets = alive(await db.sets.where('exercise_id').equals(exerciseId).toArray()).filter((s) => s.workout_id !== excludeWorkoutId);
  return referenceKg(sets);
}

// ---------- Økter ----------

export async function startWorkout(opts: { routineId?: string; name?: string; startedAt?: string } = {}): Promise<string> {
  const existing = await getActiveWorkout();
  if (existing) return existing.id;
  clearEditedSets();

  const id = uuid();
  let name = opts.name ?? defaultWorkoutName();
  let items: Pick<RoutineExercise, 'exercise_id' | 'target_sets' | 'target_reps' | 'rest_seconds'>[] = [];
  if (opts.routineId) {
    const routine = await db.routines.get(opts.routineId);
    if (routine) name = routine.name;
    items = (await routineItems(opts.routineId)).map((r) => r);
  }
  await db.workouts.add(
    touched<Workout>({
      id,
      routine_id: opts.routineId ?? null,
      name,
      started_at: opts.startedAt ?? now(),
      ended_at: null,
      notes: '',
      deleted: 0,
      updated_at: '',
      dirty: 1,
    }),
  );
  for (const item of items) {
    await addExerciseToWorkout(id, item.exercise_id, {
      restSeconds: item.rest_seconds,
      sets: item.target_sets,
      reps: item.target_reps,
    });
  }
  return id;
}

/** Starter en ny økt med samme øvelser og antall sets som en tidligere økt. */
export async function repeatWorkout(workoutId: string): Promise<string> {
  const old = await db.workouts.get(workoutId);
  const active = await getActiveWorkout();
  if (active) return active.id;
  const id = await startWorkout({ name: old?.name ?? defaultWorkoutName() });
  // Samme rutinekobling, så «forrige gang» og rutineoppdatering virker også ved gjentakelse.
  if (old?.routine_id) {
    const w = await db.workouts.get(id);
    if (w) await db.workouts.put(touched({ ...w, routine_id: old.routine_id }));
  }
  const sets = await setsForWorkout(workoutId);
  for (const we of await workoutExercises(workoutId)) {
    const n = sets.filter((s) => s.workout_exercise_id === we.id && s.completed_at && s.set_type !== 'warmup').length;
    await addExerciseToWorkout(id, we.exercise_id, {
      restSeconds: we.rest_seconds,
      sets: Math.max(n, 1),
      reps: we.target_reps ?? undefined,
    });
  }
  return id;
}

export async function addExerciseToWorkout(
  workoutId: string,
  exerciseId: string,
  opts: { restSeconds?: number; sets?: number; reps?: number } = {},
): Promise<void> {
  const existing = await workoutExercises(workoutId);
  const weId = uuid();
  // Hviletid: rutinens verdi, ellers den du sist valgte for øvelsen, ellers standard.
  const rest = opts.restSeconds ?? (await rememberedRest(exerciseId)) ?? (await getSetting('defaultRest'));
  // Vinkelen fra sist følger med (skrå/sittende øvelser). Bare satt når den finnes, så andre rader er uendret.
  const incline = await lastIncline(exerciseId, workoutId);
  await db.workout_exercises.add(
    touched<WorkoutExercise>({
      id: weId,
      workout_id: workoutId,
      exercise_id: exerciseId,
      position: existing.length ? Math.max(...existing.map((e) => e.position)) + 1 : 0,
      rest_seconds: rest,
      notes: '',
      target_reps: opts.reps ?? null,
      ...(incline !== null ? { incline } : {}),
      deleted: 0,
      updated_at: '',
      dirty: 1,
    }),
  );
  // Forhåndsutfyll med det du gjorde sist.
  const last = (await lastPerformance(exerciseId, workoutId)).filter((s) => s.set_type !== 'warmup');
  // Sport: én rad per kamp. Sport: one row per match.
  const count = opts.sets ?? (kindOf(exerciseId) === 'sport' ? 1 : Math.max(last.length, 3));
  const rows: WorkoutSet[] = [];
  for (let i = 0; i < count; i++) {
    const ref = last[i] ?? last[last.length - 1];
    rows.push(
      touched<WorkoutSet>({
        id: uuid(),
        workout_exercise_id: weId,
        workout_id: workoutId,
        exercise_id: exerciseId,
        position: i,
        weight: ref?.weight ?? 0,
        reps: opts.reps ?? ref?.reps ?? 0,
        set_type: 'normal',
        completed_at: null,
        deleted: 0,
        updated_at: '',
        dirty: 1,
      }),
    );
  }
  await db.sets.bulkAdd(rows);
}

export async function addSet(we: WorkoutExercise): Promise<void> {
  const sets = alive(await db.sets.where('workout_exercise_id').equals(we.id).toArray()).sort((a, b) => a.position - b.position);
  const prev = sets[sets.length - 1];
  await db.sets.add(
    touched<WorkoutSet>({
      id: uuid(),
      workout_exercise_id: we.id,
      workout_id: we.workout_id,
      exercise_id: we.exercise_id,
      position: prev ? prev.position + 1 : 0,
      weight: prev?.weight ?? 0,
      reps: prev?.reps ?? 0,
      set_type: prev?.set_type === 'warmup' ? 'normal' : (prev?.set_type ?? 'normal'),
      completed_at: null,
      deleted: 0,
      updated_at: '',
      dirty: 1,
    }),
  );
}

// Endringer på sets leser først og skriver så. De kjøres i en rw-transaksjon, slik at Dexie
// kjører dem én om gangen: en rask «fullfør» kan da ikke overskrive en vekt som akkurat ble lagret.

// Sett brukeren selv har endret i økta som pågår. Ferdigfylte sett fra en rutine teller ikke, så «Avslutt» bare
// spør om sett du faktisk har skrevet inn. Lagres lokalt, så det overlever at appen lastes på nytt.
// Sets the user edited in the running workout; prefilled routine sets don't count.
const EDITED_KEY = 'repgrade-edited-sets';
const MAX_EDITED = 300;

let editedCache: string[] | null = null;

function readEdited(): string[] {
  if (editedCache) return editedCache;
  try {
    const v: unknown = JSON.parse(localStorage.getItem(EDITED_KEY) ?? '[]');
    editedCache = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    editedCache = [];
  }
  return editedCache;
}

function writeEdited(ids: string[]) {
  editedCache = ids.slice(-MAX_EDITED);
  try {
    if (editedCache.length) localStorage.setItem(EDITED_KEY, JSON.stringify(editedCache));
    else localStorage.removeItem(EDITED_KEY);
  } catch {
    // Privat modus: huskes bare til appen lastes på nytt. Private mode: remembered until reload.
  }
}

/** Om brukeren selv har endret settet. Whether the user edited this set. */
export function userEditedSet(id: string): boolean {
  return readEdited().includes(id);
}

/** Glemmer endringene når økta er lagret eller forkastet. Forgets the edits when the workout ends. */
export function clearEditedSets() {
  writeEdited([]);
}

export async function updateSet(
  id: string,
  patch: Partial<Pick<WorkoutSet, 'weight' | 'reps' | 'set_type' | 'distance_km' | 'stats'>>,
  { byUser = true }: { byUser?: boolean } = {},
) {
  if (byUser) {
    const ids = readEdited();
    if (!ids.includes(id)) writeEdited([...ids, id]);
  }
  await db.transaction('rw', db.sets, async () => {
    const s = await db.sets.get(id);
    if (s) await db.sets.put(touched({ ...s, ...patch }));
  });
}

/**
 * Huker av flere sett på én gang (f.eks. «Hak av og lagre» når du glemte å huke av). Ett millisekund mellom
 * hvert, så rekkefølgen blir den samme som i økta. Ticks off several sets at once, in order.
 */
export async function completeSets(ids: string[]): Promise<void> {
  const start = Date.now();
  await db.transaction('rw', db.sets, async () => {
    for (const [i, id] of ids.entries()) {
      const s = await db.sets.get(id);
      if (s && !s.completed_at) await db.sets.put(touched({ ...s, completed_at: new Date(start + i).toISOString() }));
    }
  });
}

/** Huker av eller fjerner haken. Returnerer true når settet ble fullført. */
export async function toggleSetDone(id: string): Promise<boolean> {
  return db.transaction('rw', db.sets, async () => {
    const s = await db.sets.get(id);
    if (!s) return false;
    const completing = !s.completed_at;
    await db.sets.put(touched({ ...s, completed_at: completing ? now() : null }));
    if (completing && s.weight > 0) {
      // Neste tomme sets i samme øvelse får samme vekt, så man slipper å skrive den igjen.
      const later = (await db.sets.where('workout_exercise_id').equals(s.workout_exercise_id).toArray()).filter(
        (x) => !x.deleted && !x.completed_at && x.position > s.position && x.weight === 0 && x.set_type === s.set_type,
      );
      await db.sets.bulkPut(later.map((x) => touched({ ...x, weight: s.weight, reps: x.reps || s.reps })));
    }
    return completing;
  });
}

/** Setter samme vekt (kg) på alle uferdige arbeidssett i øvelsen, f.eks. fra et progresjonsforslag. */
export async function applyWeightToPending(weId: string, weightKg: number) {
  const pending = alive(await db.sets.where('workout_exercise_id').equals(weId).toArray()).filter(
    (s) => !s.completed_at && s.set_type !== 'warmup',
  );
  await db.sets.bulkPut(pending.map((s) => touched({ ...s, weight: weightKg })));
  // Vektene før endringen, så den kan angres. The weights before, so the change can be undone.
  return pending.map((s) => ({ id: s.id, weight: s.weight }));
}

/** Setter vektene tilbake (angre «Prøv X kg»). Puts the weights back (undo). */
export async function restoreWeights(before: { id: string; weight: number }[]) {
  await db.transaction('rw', db.sets, async () => {
    for (const b of before) {
      const s = await db.sets.get(b.id);
      if (s && !s.completed_at) await db.sets.put(touched({ ...s, weight: b.weight }));
    }
  });
}

/** Legger oppvarmingssett først i øvelsen. Eksisterende sets flyttes ned. */
export async function addWarmupSets(we: WorkoutExercise, warmups: { weight: number; reps: number }[]) {
  if (!warmups.length) return;
  await db.transaction('rw', db.sets, async () => {
    const existing = alive(await db.sets.where('workout_exercise_id').equals(we.id).toArray());
    await db.sets.bulkPut(existing.map((s) => touched({ ...s, position: s.position + warmups.length })));
    await db.sets.bulkAdd(
      warmups.map((w, i) =>
        touched<WorkoutSet>({
          id: uuid(),
          workout_exercise_id: we.id,
          workout_id: we.workout_id,
          exercise_id: we.exercise_id,
          position: i,
          weight: w.weight,
          reps: w.reps,
          set_type: 'warmup',
          completed_at: null,
          deleted: 0,
          updated_at: '',
          dirty: 1,
        }),
      ),
    );
  });
}

/**
 * Deler vekten på to for de gitte setene (for manualøvelser logget med begge manualene samlet).
 * Gir de gamle vektene tilbake, så det kan angres med restoreSetWeights.
 */
export async function halveSetWeights(ids: string[]): Promise<{ id: string; weight: number }[]> {
  const before: { id: string; weight: number }[] = [];
  await db.transaction('rw', db.sets, async () => {
    const rows = (await db.sets.bulkGet(ids)).filter((s): s is WorkoutSet => !!s && !s.deleted && s.weight > 0);
    for (const s of rows) before.push({ id: s.id, weight: s.weight });
    await db.sets.bulkPut(rows.map((s) => touched({ ...s, weight: Math.round((s.weight / 2) * 100) / 100 })));
  });
  return before;
}

export async function restoreSetWeights(prev: { id: string; weight: number }[]) {
  await db.transaction('rw', db.sets, async () => {
    for (const p of prev) {
      const s = await db.sets.get(p.id);
      if (s) await db.sets.put(touched({ ...s, weight: p.weight }));
    }
  });
}

/** Alle set (ikke slettede) for en øvelse, på tvers av økter. */
export async function setIdsForExercise(exerciseId: string): Promise<string[]> {
  return (await db.sets.where('exercise_id').equals(exerciseId).toArray()).filter((s) => !s.deleted && s.weight > 0).map((s) => s.id);
}

export async function deleteSet(id: string): Promise<Removed> {
  const s = await db.sets.get(id);
  return s ? { sets: await softDelete('sets', [s]) } : {};
}

export async function setExerciseNotes(weId: string, notes: string) {
  const we = await db.workout_exercises.get(weId);
  if (we) await db.workout_exercises.put(touched({ ...we, notes }));
}

/** Endrer et set i en ferdig økt (vekt og reps). */
export async function editSet(id: string, weight: number, reps: number) {
  await db.transaction('rw', db.sets, async () => {
    const s = await db.sets.get(id);
    if (s) await db.sets.put(touched({ ...s, weight, reps }));
  });
}

/** Endrer hviletiden i økta og husker den for øvelsen til neste gang. */
export async function setExerciseRest(weId: string, seconds: number) {
  const we = await db.workout_exercises.get(weId);
  if (!we) return;
  await db.workout_exercises.put(touched({ ...we, rest_seconds: seconds }));
  await db.kv.put({ key: `rest:${we.exercise_id}`, value: seconds });
}

export async function rememberedRest(exerciseId: string): Promise<number | undefined> {
  const v = (await db.kv.get(`rest:${exerciseId}`))?.value;
  return typeof v === 'number' ? v : undefined;
}

/** Setter benkevinkelen for øvelsen i økta (null fjerner den). Huskes til neste gang via lastIncline. */
export async function setExerciseIncline(weId: string, incline: number | null) {
  const we = await db.workout_exercises.get(weId);
  if (we) await db.workout_exercises.put(touched({ ...we, incline: incline === null ? null : clampIncline(incline) }));
}

/** Vinkelen fra sist gang øvelsen ble gjort med en vinkel satt (nyeste økt først). Incline from last time. */
export async function lastIncline(exerciseId: string, excludeWorkoutId?: string): Promise<number | null> {
  const wes = alive(await db.workout_exercises.where('exercise_id').equals(exerciseId).toArray()).filter(
    (we) => we.workout_id !== excludeWorkoutId && typeof we.incline === 'number',
  );
  if (!wes.length) return null;
  const workouts = await db.workouts.bulkGet(wes.map((we) => we.workout_id));
  const dated = wes
    .map((we, i) => ({ we, w: workouts[i] }))
    .filter((x) => x.w && !x.w.deleted)
    .sort((a, b) => (a.w!.started_at < b.w!.started_at ? 1 : -1));
  return dated[0]?.we.incline ?? null;
}

/** Notatet fra sist gang øvelsen ble gjort i en ferdig økt (f.eks. «setehøyde 4»). */
export async function lastNotes(exerciseId: string, excludeWorkoutId: string): Promise<string> {
  const wes = alive(await db.workout_exercises.where('exercise_id').equals(exerciseId).toArray()).filter(
    (we) => we.workout_id !== excludeWorkoutId && we.notes?.trim(),
  );
  if (!wes.length) return '';
  const workouts = await db.workouts.bulkGet(wes.map((we) => we.workout_id));
  const dated = wes
    .map((we, i) => ({ we, w: workouts[i] }))
    .filter((x) => x.w && !x.w.deleted && x.w.ended_at)
    .sort((a, b) => (a.w!.started_at < b.w!.started_at ? 1 : -1));
  return dated[0]?.we.notes ?? '';
}

/**
 * Bytter øvelse midt i økta (f.eks. når maskinen er opptatt). Uferdige sets beholder antallet,
 * men får vekt fra den nye øvelsens historikk. Er noen sets allerede gjort, blir de stående på
 * den gamle øvelsen, og de uferdige flyttes til en ny øvelse rett under.
 */
export async function swapWorkoutExercise(weId: string, newExerciseId: string): Promise<void> {
  const we = await db.workout_exercises.get(weId);
  if (!we || we.exercise_id === newExerciseId) return;
  const sets = alive(await db.sets.where('workout_exercise_id').equals(weId).toArray()).sort((a, b) => a.position - b.position);
  const pending = sets.filter((s) => !s.completed_at);
  const last = (await lastPerformance(newExerciseId, we.workout_id)).filter((s) => s.set_type !== 'warmup');
  const rest = (await rememberedRest(newExerciseId)) ?? we.rest_seconds;
  const incline = (await lastIncline(newExerciseId, we.workout_id)) ?? (typeof we.incline === 'number' ? null : undefined);
  const inclinePatch = incline === undefined ? {} : { incline };

  await db.transaction('rw', db.workout_exercises, db.sets, async () => {
    let target = we;
    if (pending.length === sets.length) {
      target = touched({ ...we, exercise_id: newExerciseId, rest_seconds: rest, notes: '', ...inclinePatch });
      await db.workout_exercises.put(target);
    } else {
      target = touched<WorkoutExercise>({
        ...we,
        id: uuid(),
        exercise_id: newExerciseId,
        position: we.position + 0.5,
        rest_seconds: rest,
        notes: '',
        ...inclinePatch,
        updated_at: '',
        dirty: 1,
      });
      await db.workout_exercises.add(target);
    }
    await db.sets.bulkPut(
      pending.map((s, i) => {
        const ref = last[i] ?? last[last.length - 1];
        return touched({
          ...s,
          workout_exercise_id: target.id,
          exercise_id: newExerciseId,
          position: i,
          weight: ref?.weight ?? 0,
          reps: ref?.reps ?? s.reps,
          distance_km: ref?.distance_km ?? null,
        });
      }),
    );
  });
}

export async function removeWorkoutExercise(weId: string): Promise<Removed> {
  return db.transaction('rw', db.workout_exercises, db.sets, async () => {
    const we = await db.workout_exercises.get(weId);
    if (!we) return {};
    return {
      workout_exercises: await softDelete('workout_exercises', [we]),
      sets: await softDelete('sets', await db.sets.where('workout_exercise_id').equals(weId).toArray()),
    };
  });
}

export async function moveWorkoutExercise(workoutId: string, weId: string, dir: -1 | 1) {
  const list = await workoutExercises(workoutId);
  const i = list.findIndex((e) => e.id === weId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  const a = list[i];
  const b = list[j];
  await db.workout_exercises.bulkPut([touched({ ...a, position: b.position }), touched({ ...b, position: a.position })]);
}

/** Setter ny rekkefølge på øvelsene i en økt (id-er i ønsket rekkefølge). */
export async function setWorkoutExerciseOrder(workoutId: string, ids: string[]) {
  const list = await workoutExercises(workoutId);
  const changed = list
    .map((we) => ({ we, pos: ids.indexOf(we.id) }))
    .filter(({ we, pos }) => pos >= 0 && we.position !== pos)
    .map(({ we, pos }) => touched({ ...we, position: pos }));
  if (changed.length) await db.workout_exercises.bulkPut(changed);
}

export async function renameWorkout(id: string, name: string) {
  const w = await db.workouts.get(id);
  if (w) await db.workouts.put(touched({ ...w, name }));
}

export async function setWorkoutNotes(id: string, notes: string) {
  const w = await db.workouts.get(id);
  if (w) await db.workouts.put(touched({ ...w, notes }));
}

/**
 * Avslutter økta. Sets som ikke er huket av fjernes, og øvelser uten fullførte sets fjernes.
 * Returnerer false (og gjør ingenting) hvis ingen sets er fullført.
 */
export async function finishWorkout(id: string, endedAt?: string): Promise<boolean> {
  const sets = await setsForWorkout(id);
  if (!sets.some((s) => s.completed_at)) return false;
  clearEditedSets();
  await db.transaction('rw', db.workouts, db.workout_exercises, db.sets, async () => {
    const pending = sets.filter((s) => !s.completed_at);
    await db.sets.bulkPut(pending.map((s) => touched({ ...s, deleted: 1 as const })));
    const doneWe = new Set(sets.filter((s) => s.completed_at).map((s) => s.workout_exercise_id));
    for (const we of await workoutExercises(id)) {
      if (!doneWe.has(we.id)) await db.workout_exercises.put(touched({ ...we, deleted: 1 }));
    }
    const w = await db.workouts.get(id);
    if (!w) return;
    const end = endedAt ?? now();
    await db.workouts.put(touched({ ...w, ended_at: end }));
    // Etterregistrert økt: legg settenes tidspunkt inne i øktas tidsrom, så rekorder
    // og «forrige gang» havner i riktig rekkefølge sammenlignet med andre økter.
    if (endedAt)
      await spreadSetTimes(
        sets.filter((s) => s.completed_at),
        w.started_at,
        end,
      );
  });
  return true;
}

/** Fordeler fullførte sets jevnt mellom start og slutt, i samme rekkefølge som de ble gjort. */
async function spreadSetTimes(done: WorkoutSet[], start: string, end: string) {
  const a = new Date(start).getTime();
  const b = new Date(end).getTime();
  if (!(b > a) || !done.length) return;
  const ordered = [...done].sort((x, y) => x.completed_at!.localeCompare(y.completed_at!) || x.position - y.position);
  const stepMs = (b - a) / (ordered.length + 1);
  await db.sets.bulkPut(ordered.map((s, i) => touched({ ...s, completed_at: new Date(a + stepMs * (i + 1)).toISOString() })));
}

/** Endrer navn, start og varighet på en ferdig økt. */
export async function updateWorkoutTimes(id: string, patch: { name: string; startedAt: string; durationMin: number }) {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    const w = await db.workouts.get(id);
    if (!w) return;
    const end = new Date(new Date(patch.startedAt).getTime() + Math.max(1, patch.durationMin) * 60_000).toISOString();
    const moved = patch.startedAt !== w.started_at || end !== w.ended_at;
    await db.workouts.put(touched({ ...w, name: patch.name.trim() || w.name, started_at: patch.startedAt, ended_at: end }));
    if (moved)
      await spreadSetTimes(
        (await setsForWorkout(id)).filter((s) => s.completed_at),
        patch.startedAt,
        end,
      );
  });
}

/** Første uferdige set i økta, i øvelsesrekkefølge (det neste du skal gjøre). */
export function nextPendingSet(wes: WorkoutExercise[], sets: WorkoutSet[]): WorkoutSet | undefined {
  for (const we of [...wes].sort((a, b) => a.position - b.position)) {
    const next = sets
      .filter((s) => s.workout_exercise_id === we.id && !s.completed_at && !s.deleted)
      .sort((a, b) => a.position - b.position)[0];
    if (next) return next;
  }
  return undefined;
}

/** Tidspunktet for siste fullførte set i økta (eller null). */
export async function lastSetTime(id: string): Promise<string | null> {
  const done = (await setsForWorkout(id)).filter((s) => s.completed_at).map((s) => s.completed_at!);
  return done.length ? done.sort().at(-1)! : null;
}

/** Sletter en økt med alt innhold (myk sletting). */
export async function deleteWorkout(id: string): Promise<Removed> {
  return db.transaction('rw', db.workouts, db.workout_exercises, db.sets, async () => {
    const w = await db.workouts.get(id);
    return {
      workouts: w ? await softDelete('workouts', [w]) : [],
      workout_exercises: await softDelete('workout_exercises', await db.workout_exercises.where('workout_id').equals(id).toArray()),
      sets: await softDelete('sets', await db.sets.where('workout_id').equals(id).toArray()),
    };
  });
}

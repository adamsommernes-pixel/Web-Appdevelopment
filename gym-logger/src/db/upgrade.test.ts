// Oppgraderingstester for den lokale databasen (Dexie). Appen er i bruk: ekte brukere har data i eldre
// versjoner av skjemaet, og en oppgradering må aldri miste eller ødelegge dem.
//
// Slik legger du til en ny Dexie-versjon (se også kommentaren i dexie.ts):
//   1. Legg til `this.version(N).stores({...}).upgrade(...)` i GymDB. Ikke endre eldre versjoner.
//   2. Legg skjemaet til i SCHEMAS under (fryst kopi, skrives aldri om) og en FIXTURES-rad for versjon N
//      med data slik versjon N lagret dem.
//   3. Skriv forventningene for versjon N i testen «oppgraderer data fra versjon …».
// Testen «SCHEMAS følger GymDB» feiler til trinn 2 er gjort.
//
// Upgrade tests for the local Dexie database. Real users have data in older schema versions.
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { BUILTIN_EXERCISES } from './exercises';
import { GymDB } from './dexie';

/** Frosne skjemaer per versjon. Endres aldri etter at versjonen er sluppet. */
const SCHEMAS: Record<number, Record<string, string>> = {
  1: {
    exercises: 'id, name, muscle_group, custom, dirty',
    routines: 'id, name, dirty',
    routine_exercises: 'id, routine_id, exercise_id, dirty',
    workouts: 'id, started_at, ended_at, routine_id, dirty',
    workout_exercises: 'id, workout_id, exercise_id, dirty',
    sets: 'id, workout_exercise_id, workout_id, exercise_id, completed_at, dirty',
    profiles: 'id, dirty',
    bodyweights: 'id, date, dirty',
    kv: 'key',
  },
  // 2.0: kaloridagbok
  2: {
    exercises: 'id, name, muscle_group, custom, dirty',
    routines: 'id, name, dirty',
    routine_exercises: 'id, routine_id, exercise_id, dirty',
    workouts: 'id, started_at, ended_at, routine_id, dirty',
    workout_exercises: 'id, workout_id, exercise_id, dirty',
    sets: 'id, workout_exercise_id, workout_id, exercise_id, completed_at, dirty',
    profiles: 'id, dirty',
    bodyweights: 'id, date, dirty',
    kv: 'key',
    food_entries: 'id, date, dirty',
  },
  // 2.3: forsidebilder for økter (bare lokalt)
  3: {
    exercises: 'id, name, muscle_group, custom, dirty',
    routines: 'id, name, dirty',
    routine_exercises: 'id, routine_id, exercise_id, dirty',
    workouts: 'id, started_at, ended_at, routine_id, dirty',
    workout_exercises: 'id, workout_id, exercise_id, dirty',
    sets: 'id, workout_exercise_id, workout_id, exercise_id, completed_at, dirty',
    profiles: 'id, dirty',
    bodyweights: 'id, date, dirty',
    kv: 'key',
    food_entries: 'id, date, dirty',
    photos: 'workout_id',
  },
};

const T = '2025-03-01T10:00:00.000Z';
const row = (id: string, extra: object) => ({ id, updated_at: T, deleted: 0, dirty: 0, ...extra });
const bench = BUILTIN_EXERCISES[0];
const hidden = BUILTIN_EXERCISES[1];

/** Data slik hver versjon lagret dem, med felt som manglet i tidlige utgaver av appen. */
const FIXTURES: Record<number, Record<string, object[]>> = {
  1: {
    exercises: [
      // Innebygd øvelse fra et eldre bibliotek: gammelt navn, uten `kind`
      row(bench.id, { name: 'Gammelt navn', muscle_group: bench.muscle_group, equipment: bench.equipment, custom: 0 }),
      // Innebygd øvelse brukeren har skjult
      row(hidden.id, { name: hidden.name, muscle_group: hidden.muscle_group, equipment: hidden.equipment, custom: 0, deleted: 1 }),
      row('ex-mine', { name: 'Min øvelse', muscle_group: 'Bryst', equipment: 'Manualer', custom: 1, dirty: 1 }),
    ],
    routines: [row('r1', { name: 'Push', notes: '' })],
    routine_exercises: [row('re1', { routine_id: 'r1', exercise_id: bench.id, position: 0, target_sets: 3, target_reps: '8-10' })],
    workouts: [
      row('w1', { name: 'Push', notes: '', started_at: T, ended_at: '2025-03-01T11:00:00.000Z', routine_id: 'r1' }),
      row('w2', { name: 'Aktiv', notes: '', started_at: '2025-03-02T10:00:00.000Z', ended_at: null, routine_id: null, dirty: 1 }),
    ],
    workout_exercises: [row('we1', { workout_id: 'w1', exercise_id: bench.id, position: 0, notes: '' })],
    sets: [
      row('s1', {
        workout_exercise_id: 'we1',
        workout_id: 'w1',
        exercise_id: bench.id,
        position: 0,
        weight: 80,
        reps: 8,
        set_type: 'normal',
        completed_at: T,
      }),
      row('s2', {
        workout_exercise_id: 'we1',
        workout_id: 'w1',
        exercise_id: bench.id,
        position: 1,
        weight: 85,
        reps: 6,
        set_type: 'normal',
        completed_at: null,
      }),
    ],
    profiles: [row('me', { name: 'Ola', unit: 'kg' })],
    bodyweights: [row('bw1', { date: '2025-03-01', weight: 82.5 })],
    kv: [{ key: 'restDefault', value: 120 }],
  },
};
FIXTURES[2] = {
  ...FIXTURES[1],
  food_entries: [
    row('f1', { date: '2025-03-01', meal: 'lunch', name: 'Havregrøt', kcal: 350, protein: 12, carbs: null, fat: null, dirty: 1 }),
  ],
};

FIXTURES[3] = {
  ...FIXTURES[2],
  photos: [{ workout_id: 'w1', data: new Uint8Array([255, 216, 255]).buffer, type: 'image/jpeg', width: 3, height: 1, updated_at: T }],
};

/** Lager en database slik versjon `v` av appen etterlot den. */
async function seed(name: string, v: number) {
  const old = new Dexie(name);
  old.version(v).stores(SCHEMAS[v]);
  await old.open();
  for (const [table, rows] of Object.entries(FIXTURES[v])) await old.table(table).bulkAdd(rows);
  old.close();
}

const schemaOf = (d: Dexie) =>
  Object.fromEntries(d.tables.map((t) => [t.name, [t.schema.primKey.src, ...t.schema.indexes.map((i) => i.src)].join(', ')]));

describe('oppgradering av lokal database', () => {
  it('SCHEMAS følger GymDB (frys hver ny versjon her)', async () => {
    const gym = new GymDB('schema-check');
    await gym.open();
    const latest = Math.max(...Object.keys(SCHEMAS).map(Number));
    expect(gym.verno).toBe(latest);
    expect(schemaOf(gym)).toEqual(SCHEMAS[latest]);
    expect(Object.keys(FIXTURES).map(Number)).toEqual(Object.keys(SCHEMAS).map(Number));
    gym.close();
  });

  for (const v of Object.keys(SCHEMAS).map(Number)) {
    it(`oppgraderer data fra versjon ${v} uten tap`, async () => {
      const name = `upgrade-v${v}`;
      await seed(name, v);
      const gym = new GymDB(name);
      await gym.open();

      // Alt brukeren laget er der, uendret
      for (const t of [
        'routines',
        'routine_exercises',
        'workouts',
        'workout_exercises',
        'sets',
        'profiles',
        'bodyweights',
        'kv',
      ] as const) {
        expect(await gym.table(t).toArray(), t).toEqual(FIXTURES[v][t]);
      }
      // Kaloridagboka: tom etter oppgradering fra v1, uendret fra v2
      expect(await gym.food_entries.toArray()).toEqual(FIXTURES[v].food_entries ?? []);
      expect(await gym.food_entries.where('date').equals('2025-03-01').count()).toBe(FIXTURES[v].food_entries?.length ?? 0);
      expect(await gym.exercises.get('ex-mine')).toEqual(FIXTURES[v].exercises[2]);
      // Forsidebilder: tom tabell fra v1/v2, uendret fra v3
      const photos = await gym.photos.toArray();
      expect(photos.map((p) => [p.workout_id, p.type, p.width, new Uint8Array(p.data).length])).toEqual(
        ((FIXTURES[v].photos ?? []) as { workout_id: string; type: string; width: number }[]).map((p) => [
          p.workout_id,
          p.type,
          p.width,
          3,
        ]),
      );
      // Indeksene virker på gamle rader
      expect(await gym.sets.where('workout_id').equals('w1').count()).toBe(2);
      expect((await gym.workouts.orderBy('started_at').last())?.id).toBe('w2');
      expect(await gym.exercises.where('custom').equals(1).count()).toBe(1);

      // Innebygde øvelser er oppdatert til dagens bibliotek, uten å vise fram skjulte
      const b = await gym.exercises.get(bench.id);
      expect(b).toMatchObject({ name: bench.name, kind: bench.kind, deleted: 0 });
      expect((await gym.exercises.get(hidden.id))?.deleted).toBe(1);
      expect(await gym.exercises.where('custom').equals(0).count()).toBe(BUILTIN_EXERCISES.length);
      gym.close();

      // Å åpne på nytt endrer ingenting
      const again = new GymDB(name);
      await again.open();
      expect(await again.exercises.count()).toBe(BUILTIN_EXERCISES.length + 1);
      expect(await again.sets.toArray()).toEqual(FIXTURES[v].sets);
      again.close();
    });
  }
});

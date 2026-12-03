// Tester RepGrade-koblingen (MCP-serveren i supabase/functions/mcp/handler.ts) med en falsk database.
// Tests the MCP connector logic against an in-memory database.
import { describe, expect, it } from 'vitest';
import { estimate1RM as appEstimate } from './calc';
import { mcpExerciseFile } from './mcpExercises';
import exercisesSource from '../../supabase/functions/mcp/exercises.ts?raw';
import {
  PROTOCOL_VERSIONS,
  TOOLS,
  estimate1RM,
  formatSet,
  handle,
  type Ctx,
  type Db,
  type SetRow,
  type WorkoutRow,
} from '../../supabase/functions/mcp/handler';

const URL_ = 'https://x.supabase.co/functions/v1/mcp';

const workouts: WorkoutRow[] = [
  { id: 'w1', name: 'Push A', started_at: '2026-11-02T17:00:00.000Z', ended_at: '2026-11-02T18:05:00.000Z', notes: '', routine_id: 'r1' },
  {
    id: 'w2',
    name: 'Push A',
    started_at: '2026-11-09T17:00:00.000Z',
    ended_at: '2026-11-09T18:00:00.000Z',
    notes: 'Strong day',
    routine_id: 'r1',
  },
  { id: 'w3', name: 'Legs', started_at: '2026-11-10T17:00:00.000Z', ended_at: null, notes: '', routine_id: null },
];
const set = (p: Partial<SetRow> & Pick<SetRow, 'workout_id' | 'exercise_id' | 'weight' | 'reps'>): SetRow => ({
  workout_exercise_id: `${p.workout_id}-${p.exercise_id}`,
  position: 0,
  set_type: 'normal',
  completed_at: '2026-11-02T17:10:00.000Z',
  ...p,
});
const sets: SetRow[] = [
  set({ workout_id: 'w1', exercise_id: 'ex-benkpress', weight: 60, reps: 10, set_type: 'warmup', position: 0 }),
  set({ workout_id: 'w1', exercise_id: 'ex-benkpress', weight: 100, reps: 5, position: 1 }),
  set({ workout_id: 'w1', exercise_id: 'ex-benkpress', weight: 100, reps: 4, position: 2, completed_at: null }),
  set({ workout_id: 'w2', exercise_id: 'ex-benkpress', weight: 105, reps: 3, position: 0, completed_at: '2026-11-09T17:10:00.000Z' }),
  set({ workout_id: 'w2', exercise_id: 'ex-benkpress', weight: 90, reps: 10, position: 1, completed_at: '2026-11-09T17:15:00.000Z' }),
  set({ workout_id: 'w2', exercise_id: 'own-dips', weight: 10, reps: 8, completed_at: '2026-11-09T17:30:00.000Z' }),
  set({ workout_id: 'w3', exercise_id: 'ex-kneboy', weight: 140, reps: 5, completed_at: '2026-11-10T17:10:00.000Z' }),
];

/** Endringene den falske databasen har fått. Writes the fake database received. */
type Written = { table: string; rows: Record<string, unknown>[] }[];

function fakeDb(opts: { canWrite?: boolean; written?: Written } = {}): Db {
  const inRange = (iso: string, from?: string, to?: string) => (!from || iso >= from) && (!to || iso <= to);
  return {
    profile: async () => ({
      name: 'Ola',
      goal: 'strength',
      experience: 'intermediate',
      weekly_target: 3,
      bodyweight_kg: 80,
      height_cm: 180,
      birth_year: 1995,
    }),
    workouts: async ({ from, to, limit, ids }) =>
      workouts
        .filter((w) => (!ids || ids.includes(w.id)) && inRange(w.started_at, from, to))
        .sort((a, b) => b.started_at.localeCompare(a.started_at))
        .slice(0, limit ?? 1e9),
    workoutExercises: async (ids) => {
      const seen = new Map<
        string,
        { id: string; workout_id: string; exercise_id: string; position: number; notes: string; incline?: number }
      >();
      for (const s of sets.filter((s) => ids.includes(s.workout_id))) {
        if (!seen.has(s.workout_exercise_id)) {
          seen.set(s.workout_exercise_id, {
            id: s.workout_exercise_id,
            workout_id: s.workout_id,
            exercise_id: s.exercise_id,
            position: seen.size,
            notes: '',
            ...(s.exercise_id === 'ex-benkpress' ? { incline: 0 } : {}),
          });
        }
      }
      return [...seen.values()];
    },
    sets: async ({ workoutIds, exerciseIds, from, to }) =>
      sets.filter(
        (s) =>
          s.completed_at &&
          (!workoutIds || workoutIds.includes(s.workout_id)) &&
          (!exerciseIds || exerciseIds.includes(s.exercise_id)) &&
          inRange(s.completed_at, from, to),
      ),
    exercises: async () => [{ id: 'own-dips', name: 'Weighted dips', muscle_group: 'Triceps', kind: 'bodyweight' }],
    routines: async () => [
      { id: 'r2', name: 'Pull A', notes: '', folder: 'PPL', position: 2 },
      { id: 'r1', name: 'Push A', notes: 'Heavy', folder: 'PPL', position: 1 },
      { id: 'r3', name: 'Arms', notes: '', folder: null, position: null },
    ],
    routineExercises: async () => [
      {
        id: 're1',
        routine_id: 'r1',
        exercise_id: 'ex-benkpress',
        position: 0,
        target_sets: 3,
        target_reps: 5,
        rest_seconds: 180,
        notes: '8–12 reps',
      },
      { id: 're2', routine_id: 'r1', exercise_id: 'own-dips', position: 1, target_sets: 3, target_reps: 10, rest_seconds: 90 },
    ],
    bodyweights: async () => [
      { date: '2026-11-01T08:00:00.000Z', weight_kg: 81.2 },
      { date: '2026-11-08T08:00:00.000Z', weight_kg: 80.4 },
    ],
    canWrite: async () => !!opts.canWrite,
    write: async (table, rows) => void opts.written?.push({ table, rows }),
  };
}

const ctx: Ctx = {
  publicUrl: URL_,
  authServer: 'https://x.supabase.co/auth/v1',
  authenticate: async (token) => (token === 'good' ? fakeDb() : null),
  now: () => new Date('2026-11-12T12:00:00.000Z'),
};

const post = (body: unknown, token: string | null = 'good') =>
  handle(
    new Request(URL_, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    }),
    ctx,
  );

async function call(name: string, args: Record<string, unknown> = {}) {
  const res = await post({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  const { result } = (await res.json()) as {
    result: { isError?: boolean; structuredContent: Record<string, unknown>; content: { text: string }[] };
  };
  return result;
}

describe('MCP-koblingen: protokoll og innlogging', () => {
  it('den genererte øvelseslista er oppdatert (kjør npx tsx scripts/make-mcp-exercises.ts)', () => {
    expect(exercisesSource).toBe(mcpExerciseFile());
  });

  it('publiserer hvor man logger inn (RFC 9728), uten nøkkel', async () => {
    const res = await handle(new Request(`${URL_}/.well-known/oauth-protected-resource`), ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ resource: URL_, authorization_servers: ['https://x.supabase.co/auth/v1'] });
  });

  it('svarer 401 med veien til innloggingen uten eller med ugyldig nøkkel', async () => {
    const none = await post({ jsonrpc: '2.0', id: 1, method: 'initialize' }, null);
    expect(none.status).toBe(401);
    expect(none.headers.get('www-authenticate')).toBe(`Bearer resource_metadata="${URL_}/.well-known/oauth-protected-resource"`);
    const bad = await post({ jsonrpc: '2.0', id: 1, method: 'initialize' }, 'bad');
    expect(bad.status).toBe(401);
    expect(bad.headers.get('www-authenticate')).toContain('error="invalid_token"');
  });

  it('svarer på CORS-forespørsler og avviser GET-strøm', async () => {
    expect((await handle(new Request(URL_, { method: 'OPTIONS' }), ctx)).status).toBe(204);
    const get = await handle(new Request(URL_, { headers: { authorization: 'Bearer good' } }), ctx);
    expect(get.status).toBe(405);
  });

  it('initialize: bruker klientens versjon når vi kan den, ellers den nyeste', async () => {
    const a = await (await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } })).json();
    expect(a.result).toMatchObject({ protocolVersion: '2025-06-18', serverInfo: { name: 'repgrade' }, capabilities: { tools: {} } });
    const b = await (await post({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '1999-01-01' } })).json();
    expect(b.result.protocolVersion).toBe(PROTOCOL_VERSIONS[0]);
  });

  it('varsler gir 202 uten innhold; ukjente metoder gir -32601; batch gir liste', async () => {
    expect((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202);
    expect((await (await post({ jsonrpc: '2.0', id: 3, method: 'nope' })).json()).error.code).toBe(-32601);
    const batch = await (
      await post([
        { jsonrpc: '2.0', id: 1, method: 'ping' },
        { jsonrpc: '2.0', method: 'notifications/initialized' },
      ])
    ).json();
    expect(batch).toEqual([{ jsonrpc: '2.0', id: 1, result: {} }]);
  });

  it('tools/list: lesing er merket, bare tre verktøy kan endre, ingen sletter, og interne felt sendes ikke', async () => {
    const { result } = await (await post({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).json();
    expect(result.tools).toHaveLength(TOOLS.length);
    const writers = result.tools.filter((t: { annotations: { readOnlyHint: boolean } }) => !t.annotations.readOnlyHint);
    expect(writers.map((t: { name: string }) => t.name).sort()).toEqual(['create_routine', 'log_workout', 'update_routine']);
    expect(result.tools.some((t: { name: string }) => /delete|remove/.test(t.name))).toBe(false);
    for (const tool of result.tools) {
      expect(tool.inputSchema.type).toBe('object');
      expect(tool).not.toHaveProperty('run');
    }
  });

  it('ugyldig parse gir -32700', async () => {
    const res = await handle(new Request(URL_, { method: 'POST', headers: { authorization: 'Bearer good' }, body: '{oops' }), ctx);
    expect((await res.json()).error.code).toBe(-32700);
  });
});

describe('MCP-koblingen: verktøyene', () => {
  it('1RM regnes som i appen', () => {
    for (const [w, r] of [
      [100, 5],
      [60, 1],
      [0, 5],
      [82.5, 12],
    ])
      expect(estimate1RM(w, r)).toBe(appEstimate(w, r));
  });

  it('formatSet følger øvelsestypen', () => {
    const s = set({ workout_id: 'w', exercise_id: 'e', weight: 22.6796, reps: 8 });
    expect(formatSet(s, 'weight')).toBe('22.68kg×8');
    expect(formatSet({ ...s, set_type: 'warmup' }, 'weight')).toBe('22.68kg×8 (W)');
    expect(formatSet({ ...s, weight: 0 }, 'bodyweight')).toBe('8 reps');
    expect(formatSet({ ...s, weight: 10 }, 'bodyweight')).toBe('8 reps +10kg');
    expect(formatSet({ ...s, reps: 45, weight: 0 }, 'time')).toBe('45s');
    expect(formatSet({ ...s, reps: 30, distance_km: 5.25 }, 'cardio')).toBe('30min 5.25km');
    expect(formatSet({ ...s, reps: 90, stats: { goals: 2, assists: 0 } }, 'sport')).toBe('90min (2 goals)');
  });

  it('get_overview: profil, antall og mest trente øvelser', async () => {
    const r = (await call('get_overview')).structuredContent;
    expect(r).toMatchObject({ total_workouts: 3, first_workout: '2026-11-02', last_workout: '2026-11-10', today: '2026-11-12' });
    expect(r.profile).toMatchObject({ goal: 'strength', bodyweight_kg: 80.4 });
    expect((r.top_exercises_90_days as { exercise: string }[])[0]).toEqual({ exercise: 'Bench press', sessions: 2, work_sets: 3 });
    expect((r.workouts_per_week as { workouts: number }[]).slice(0, 2).map((w) => w.workouts)).toEqual([2, 1]);
  });

  it('list_workouts: nyeste først, bare fullførte sets, egne øvelser med navn', async () => {
    const r = (await call('list_workouts', { limit: 2 })).structuredContent as { workouts: Record<string, unknown>[] };
    expect(r.workouts.map((w) => w.id)).toEqual(['w3', 'w2']);
    expect(r.workouts[0]).toMatchObject({ unfinished: true, volume_kg: 700 });
    expect(r.workouts[1]).toMatchObject({ duration_min: 60, notes: 'Strong day' });
    expect(r.workouts[1].exercises).toEqual([
      { exercise: 'Bench press', muscle_group: 'Chest', sets: ['105kg×3', '90kg×10'], best_e1rm_kg: 120 },
      { exercise: 'Weighted dips', muscle_group: 'Triceps', sets: ['8 reps +10kg'] },
    ]);
  });

  it('list_workouts: avviser ugyldige datoer som verktøyfeil', async () => {
    const r = await call('list_workouts', { from: 'last week' });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toContain('from must be a date');
  });

  it('get_workout: én økt, og tydelig feil for ukjent id', async () => {
    expect((await call('get_workout', { id: 'w1' })).structuredContent.workout).toMatchObject({
      name: 'Push A',
      exercises: [{ sets: ['60kg×10 (W)', '100kg×5'], best_e1rm_kg: 116.67 }],
    });
    expect((await call('get_workout', { id: 'zzz' })).isError).toBe(true);
  });

  it('get_exercise_history: finner øvelsen på norsk og gir økter og rekorder', async () => {
    const r = (await call('get_exercise_history', { exercise: 'Benkpress' })).structuredContent;
    expect(r).toMatchObject({ exercise: 'Bench press', total_sessions: 2 });
    expect(r.all_time).toEqual({
      heaviest: { set: '105kg×3', date: '2026-11-09' },
      best_e1rm: { kg: 120, set: '90kg×10', date: '2026-11-09' },
      most_reps: { set: '90kg×10', date: '2026-11-09' },
    });
    expect((r.sessions as { workout_id: string; top_weight_kg: number }[]).map((s) => [s.workout_id, s.top_weight_kg])).toEqual([
      ['w2', 105],
      ['w1', 100],
    ]);
  });

  it('get_exercise_history: ukjent øvelse gir verktøyfeil; øvelse uten sets gir tom liste', async () => {
    expect((await call('get_exercise_history', { exercise: 'underwater basket weaving' })).isError).toBe(true);
    expect((await call('get_exercise_history', { exercise: 'deadlift' })).structuredContent.sessions).toEqual([]);
  });

  it('get_personal_records: per øvelse med vekt, ikke kroppsvekt eller oppvarming', async () => {
    const r = (await call('get_personal_records')).structuredContent as { records: { exercise: string }[] };
    expect(r.records.map((x) => x.exercise)).toEqual(['Bench press', 'Squat']);
    expect(r.records[1]).toMatchObject({ sessions: 1, heaviest: { set: '140kg×5', date: '2026-11-10' } });
  });

  it('list_routines: mapper i rekkefølge, notater med', async () => {
    const r = (await call('list_routines')).structuredContent as {
      folders: { folder: string; routines: { name: string; exercises: unknown[] }[] }[];
      without_folder: { name: string }[];
    };
    expect(r.folders.map((f) => [f.folder, f.routines.map((x) => x.name)])).toEqual([['PPL', ['Push A', 'Pull A']]]);
    expect(r.folders[0].routines[0].exercises[0]).toEqual({
      exercise: 'Bench press',
      sets: 3,
      reps: 5,
      rest_seconds: 180,
      notes: '8–12 reps',
    });
    expect(r.without_folder.map((x) => x.name)).toEqual(['Arms']);
  });

  it('get_bodyweight og search_exercises', async () => {
    expect((await call('get_bodyweight')).structuredContent.entries).toEqual([
      { date: '2026-11-01', weight_kg: 81.2 },
      { date: '2026-11-08', weight_kg: 80.4 },
    ]);
    const found = (await call('search_exercises', { query: 'dips' })).structuredContent.exercises as { name: string; own: boolean }[];
    expect(found.find((e) => e.name === 'Weighted dips')).toMatchObject({ own: true });
  });
});

describe('MCP-koblingen: endringer', () => {
  let ids = 0;
  const writing = (canWrite: boolean) => {
    const written: Written = [];
    const c: Ctx = {
      ...ctx,
      newId: () => `new-${++ids}`,
      authenticate: async (tk) => (tk === 'good' ? fakeDb({ canWrite, written }) : null),
    };
    const run = async (name: string, args: Record<string, unknown>) => {
      const res = await handle(
        new Request(URL_, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: 'Bearer good' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
        }),
        c,
      );
      return (await res.json()).result as { isError?: boolean; structuredContent: Record<string, never>; content: { text: string }[] };
    };
    return { written, run };
  };
  const routine = {
    name: 'Push B',
    folder: 'PPL',
    exercises: [
      { exercise: 'benkpress', sets: 4, reps: 6 },
      { exercise: 'Weighted dips', sets: 3, reps: 10, rest_seconds: 90 },
    ],
  };

  it('er av til brukeren slår det på i appen, og skriver da ingenting', async () => {
    const { written, run } = writing(false);
    for (const [name, args] of [
      ['create_routine', routine],
      ['update_routine', { id: 'r1', name: 'X' }],
      ['log_workout', { name: 'Push', date: '2026-11-11', exercises: [{ exercise: 'squat', sets: [{ weight_kg: 100, reps: 5 }] }] }],
    ] as const) {
      const r = await run(name, args as Record<string, unknown>);
      expect(r.isError).toBe(true);
      expect(r.content[0].text).toMatch(/Profile → Settings → Claude and ChatGPT/);
    }
    expect(written).toEqual([]);
  });

  it('create_routine: lager rutinen bakerst, i mappen, med øvelsene funnet på navn', async () => {
    const { written, run } = writing(true);
    const r = await run('create_routine', routine);
    expect(r.isError).toBeUndefined();
    const [routines, items] = written;
    expect(routines.table).toBe('routines');
    expect(routines.rows[0]).toMatchObject({ name: 'Push B', folder: 'PPL', position: 3, deleted: 0, source: null });
    expect(items.table).toBe('routine_exercises');
    expect(items.rows.map((x) => [x.exercise_id, x.target_sets, x.target_reps, x.rest_seconds, x.position])).toEqual([
      ['ex-benkpress', 4, 6, 120, 0],
      ['own-dips', 3, 10, 90, 1],
    ]);
    expect(items.rows.every((x) => x.routine_id === routines.rows[0].id)).toBe(true);
  });

  it('update_routine: bytter navn, og erstatter øvelsene ved å markere de gamle som slettet (ingen sletting)', async () => {
    const { written, run } = writing(true);
    const r = await run('update_routine', { id: 'r1', name: 'Push heavy', exercises: [{ exercise: 'squat', sets: 5, reps: 5 }] });
    expect(r.isError).toBeUndefined();
    expect(written[0].rows[0]).toMatchObject({ id: 'r1', name: 'Push heavy', folder: 'PPL', notes: 'Heavy' });
    expect(written[1].rows.map((x) => [x.id, x.deleted])).toEqual([
      ['re1', 1],
      ['re2', 1],
    ]);
    expect(written[2].rows[0]).toMatchObject({ exercise_id: 'ex-kneboy', target_sets: 5, routine_id: 'r1', deleted: 0 });
    expect((await run('update_routine', { id: 'nope' })).isError).toBe(true);
  });

  it('log_workout: økt, øvelser og fullførte sett, midt på dagen for en dato', async () => {
    const { written, run } = writing(true);
    const r = await run('log_workout', {
      name: 'Legs',
      date: '2026-11-11',
      duration_min: 50,
      exercises: [
        {
          exercise: 'Knebøy',
          sets: [
            { weight_kg: 60, reps: 8, type: 'warmup' },
            { weight_kg: 120, reps: 5 },
          ],
        },
      ],
    });
    expect(r.isError).toBeUndefined();
    const [w, wes, sets] = written;
    expect(w.rows[0]).toMatchObject({ name: 'Legs', started_at: '2026-11-11T12:00:00.000Z', ended_at: '2026-11-11T12:50:00.000Z' });
    expect(wes.rows[0]).toMatchObject({ exercise_id: 'ex-kneboy', workout_id: w.rows[0].id });
    expect(sets.rows.map((x) => [x.weight, x.reps, x.set_type, x.completed_at])).toEqual([
      [60, 8, 'warmup', '2026-11-11T12:50:00.000Z'],
      [120, 5, 'normal', '2026-11-11T12:50:00.000Z'],
    ]);
    expect(r.structuredContent.logged).toMatchObject({ exercises: [{ exercise: 'Squat', sets: ['60kg×8 (W)', '120kg×5'] }] });
  });

  it('avviser ukjente øvelser, tall utenfor grensene og økter fram i tid, uten å skrive noe', async () => {
    const { written, run } = writing(true);
    const unknown = await run('create_routine', { name: 'X', exercises: [{ exercise: 'zzz frobnicate', sets: 3, reps: 5 }] });
    expect(unknown.isError).toBe(true);
    expect(unknown.content[0].text).toMatch(/No exercise called/);
    expect((await run('create_routine', { name: 'X', exercises: [{ exercise: 'squat', sets: 99, reps: 5 }] })).isError).toBe(true);
    expect(
      (
        await run('log_workout', {
          name: 'X',
          date: '2026-11-11',
          exercises: [{ exercise: 'squat', sets: [{ weight_kg: 5000, reps: 5 }] }],
        })
      ).isError,
    ).toBe(true);
    expect(
      (await run('log_workout', { name: 'X', date: '2027-01-01', exercises: [{ exercise: 'squat', sets: [{ reps: 5 }] }] })).isError,
    ).toBe(true);
    expect(written).toEqual([]);
  });
});

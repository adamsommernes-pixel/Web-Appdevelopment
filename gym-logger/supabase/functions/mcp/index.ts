// Supabase Edge Function: RepGrade-koblingen (MCP-server) for Claude, ChatGPT og andre KI-assistenter.
// Adressen brukerne legger inn: https://<prosjekt>.supabase.co/functions/v1/mcp
// Deploy: supabase functions deploy mcp --no-verify-jwt
//   (--no-verify-jwt fordi klienten først spør uten nøkkel for å finne innloggingen; serveren sjekker selv
//   nøkkelen på hver forespørsel.) Oppsett i Supabase Auth: se docs/AI_CONNECTOR.md.
// Logikken ligger i handler.ts (testes i src/lib/mcp.test.ts). Her kobles den til databasen.
// The RepGrade MCP connector. Deploy with --no-verify-jwt: the server checks the token itself on every request.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';
import { handle, type Db, type ProfileRow, type WorkoutRow, type WriteTable } from './handler.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const SUPABASE_URL = env('SUPABASE_URL');
const ANON_KEY = env('SUPABASE_ANON_KEY');
/** Kan overstyres hvis funksjonen nås via et eget domene. Override when served from a custom domain. */
const PUBLIC_URL = env('MCP_PUBLIC_URL') || `${SUPABASE_URL}/functions/v1/mcp`;

const PAGE = 1000;
const CHUNK = 100;

// deno-lint-ignore no-explicit-any
type Query = any;

/** Henter alle sidene (PostgREST gir maks 1000 rader per svar). Fetches every page. */
async function all<T>(build: () => Query): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build().range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) return out;
  }
}

/** Kjører en spørring per bit av id-lista, så adressen ikke blir for lang. Queries id lists in chunks. */
async function chunked<T>(ids: string[], run: (part: string[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) out.push(...(await run(ids.slice(i, i + CHUNK))));
  return out;
}

function supabaseDb(c: SupabaseClient, userId: string): Db {
  const from = (table: string, cols: string): Query => c.from(table).select(cols).eq('user_id', userId).eq('deleted', 0);
  return {
    async profile() {
      const { data, error } = await from('profiles', 'name, goal, experience, weekly_target, bodyweight_kg, height_cm, birth_year, sex')
        .eq('id', userId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data as ProfileRow | null;
    },
    async workouts({ from: since, to, limit, ids }) {
      const cols = 'id, name, started_at, ended_at, notes, routine_id';
      const q = () => {
        let b = from('workouts', cols);
        if (since) b = b.gte('started_at', since);
        if (to) b = b.lte('started_at', to);
        return b.order('started_at', { ascending: false }).order('id');
      };
      if (ids) return chunked(ids, (part) => all<WorkoutRow>(() => q().in('id', part)));
      if (limit) {
        const { data, error } = await q().limit(limit);
        if (error) throw new Error(error.message);
        return (data ?? []) as WorkoutRow[];
      }
      return all<WorkoutRow>(q);
    },
    workoutExercises(workoutIds) {
      return chunked(workoutIds, (part) =>
        all(() => from('workout_exercises', 'id, workout_id, exercise_id, position, notes, incline').in('workout_id', part).order('id')),
      );
    },
    sets({ workoutIds, exerciseIds, from: since, to }) {
      const cols = 'workout_exercise_id, workout_id, exercise_id, position, weight, reps, distance_km, stats, set_type, completed_at';
      const q = () => {
        let b = from('sets', cols).not('completed_at', 'is', null);
        if (since) b = b.gte('completed_at', since);
        if (to) b = b.lte('completed_at', to);
        return b.order('completed_at', { ascending: false }).order('id');
      };
      if (workoutIds) return chunked(workoutIds, (part) => all(() => q().in('workout_id', part)));
      if (exerciseIds) return chunked(exerciseIds, (part) => all(() => q().in('exercise_id', part)));
      return all(q);
    },
    exercises() {
      return all(() => from('exercises', 'id, name, muscle_group, kind').order('id'));
    },
    routines() {
      return all(() => from('routines', 'id, name, notes, folder, position, source').order('id'));
    },
    routineExercises() {
      return all(() =>
        from('routine_exercises', 'id, routine_id, exercise_id, position, target_sets, target_reps, rest_seconds, notes').order('id'),
      );
    },
    bodyweights({ from: since, to }) {
      return all(() => {
        let b = from('bodyweights', 'date, weight_kg');
        if (since) b = b.gte('date', since);
        if (to) b = b.lte('date', to);
        return b.order('date').order('id');
      });
    },
    async canWrite() {
      // Valget gjøres i appen (026_ai_settings.sql). Mangler raden, er det av. Off unless turned on in the app.
      const { data, error } = await c.from('ai_settings').select('can_write').eq('user_id', userId).maybeSingle();
      if (error) throw new Error(error.message);
      return data?.can_write === true;
    },
    async write(table: WriteTable, rows: Record<string, unknown>[]) {
      if (!rows.length) return;
      // Med brukerens egen nøkkel: databasen godtar bare egne rader (RLS). With the user's own token (RLS).
      const { error } = await c.from(table).upsert(
        rows.map((r) => ({ ...r, user_id: userId })),
        { onConflict: 'user_id,id' },
      );
      if (error) throw new Error(error.message);
    },
  };
}

Deno.serve((req) =>
  handle(req, {
    publicUrl: PUBLIC_URL,
    authServer: `${SUPABASE_URL}/auth/v1`,
    async authenticate(token) {
      const client = createClient(SUPABASE_URL, ANON_KEY, {
        global: { headers: { Authorization: `Bearer ${token}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      // Spør Supabase Auth om nøkkelen fortsatt er gyldig (også om tilgangen er trukket tilbake).
      const { data, error } = await client.auth.getUser(token);
      if (error || !data.user) return null;
      return supabaseDb(client, data.user.id);
    },
    log: (msg, detail) => console.error(msg, detail ?? ''),
  }),
);

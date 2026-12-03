// RepGrade-koblingen for Claude, ChatGPT og andre KI-assistenter: en MCP-server (Model Context Protocol) over
// «Streamable HTTP», uten tilstand mellom forespørslene. Innlogging skjer med Supabase Auth som OAuth 2.1-server;
// hver forespørsel har brukerens tilgangsnøkkel, og databasen viser bare brukerens egne rader (RLS).
// Alle verktøyene bare leser. Logikken er uten Deno- og npm-avhengigheter, så den testes med Vitest
// (src/lib/mcp.test.ts). index.ts kobler den til Supabase. Oppsett: docs/AI_CONNECTOR.md.
//
// The RepGrade connector for AI assistants: a stateless MCP server over Streamable HTTP. Sign-in uses Supabase
// Auth as the OAuth 2.1 server; every request carries the user's access token and row-level security limits the
// data to their own rows. All tools are read-only.
import { BUILTIN } from './exercises.ts';

// ---------- Rader fra databasen (bare kolonnene som brukes) ----------

export interface ProfileRow {
  name: string;
  goal: string;
  experience: string;
  weekly_target: number;
  bodyweight_kg: number | null;
  height_cm: number | null;
  birth_year: number | null;
  sex?: string | null;
}
export interface WorkoutRow {
  id: string;
  name: string;
  started_at: string;
  ended_at: string | null;
  notes: string;
  routine_id: string | null;
}
export interface WorkoutExerciseRow {
  id: string;
  workout_id: string;
  exercise_id: string;
  position: number;
  notes: string;
  incline?: number | null;
}
export interface SetRow {
  workout_exercise_id: string;
  workout_id: string;
  exercise_id: string;
  position: number;
  weight: number;
  reps: number;
  distance_km?: number | null;
  stats?: Record<string, number> | null;
  set_type: string;
  completed_at: string | null;
}
export interface ExerciseRow {
  id: string;
  name: string;
  muscle_group: string;
  kind?: string | null;
}
export interface RoutineRow {
  id: string;
  source?: string | null;
  name: string;
  notes: string;
  folder?: string | null;
  position?: number | null;
}
export interface RoutineExerciseRow {
  /** Med når den trengs for å endre rutinen. Present when the routine is to be changed. */
  id?: string;
  routine_id: string;
  exercise_id: string;
  position: number;
  target_sets: number;
  target_reps: number;
  rest_seconds: number;
  notes?: string | null;
}
export interface BodyweightRow {
  date: string;
  weight_kg: number;
}

/**
 * Lesing fra databasen for én innlogget bruker. Alle gir bare rader som ikke er slettet.
 * Database reads for one signed-in user; all of them leave out deleted rows.
 */
export interface Db {
  profile(): Promise<ProfileRow | null>;
  /** Nyeste først. from/to gjelder started_at (ISO). Newest first. */
  workouts(q: { from?: string; to?: string; limit?: number; ids?: string[] }): Promise<WorkoutRow[]>;
  workoutExercises(workoutIds: string[]): Promise<WorkoutExerciseRow[]>;
  /** Bare fullførte sets. from/to gjelder completed_at. Only completed sets. */
  sets(q: { workoutIds?: string[]; exerciseIds?: string[]; from?: string; to?: string }): Promise<SetRow[]>;
  /** Brukerens egne øvelser. The user's own exercises. */
  exercises(): Promise<ExerciseRow[]>;
  routines(): Promise<RoutineRow[]>;
  routineExercises(): Promise<RoutineExerciseRow[]>;
  bodyweights(q: { from?: string; to?: string }): Promise<BodyweightRow[]>;
  /** Har brukeren slått på endringer i appen (ai_settings.can_write)? Has the user allowed changes in the app? */
  canWrite(): Promise<boolean>;
  /** Lagrer hele rader (ny eller endret, etter id) for brukeren. Saves whole rows for the user. */
  write(table: WriteTable, rows: Record<string, unknown>[]): Promise<void>;
}

export type WriteTable = 'routines' | 'routine_exercises' | 'workouts' | 'workout_exercises' | 'sets';

export interface Ctx {
  /** Den offentlige adressen til serveren, f.eks. https://<prosjekt>.supabase.co/functions/v1/mcp */
  publicUrl: string;
  /** Supabase Auth som OAuth-server: https://<prosjekt>.supabase.co/auth/v1 */
  authServer: string;
  /** Sjekker tilgangsnøkkelen. null = ugyldig eller utløpt. Checks the token; null when invalid. */
  authenticate(token: string): Promise<Db | null>;
  /** For tester: «nå». */
  now?: () => Date;
  log?: (msg: string, detail?: unknown) => void;
  /** For tester: nye id-er. New ids (for tests). */
  newId?: () => string;
}

// ---------- Protokoll ----------

export const SERVER_INFO = { name: 'repgrade', title: 'RepGrade', version: '1.0.0' };
/** Nyeste først. Klientens versjon brukes hvis vi kan den. Newest first. */
export const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const INSTRUCTIONS =
  "RepGrade is the user's strength training log. All weights are in kg. Use get_overview first for context, " +
  'list_workouts for recent sessions, get_exercise_history and get_personal_records for progress on a lift, ' +
  'and list_routines for their saved routines. Sets are written as weight×reps; (W) = warm-up, (D) = drop set, ' +
  '(F) = to failure. e1RM is the estimated one-rep max (Epley). If the user has allowed changes in the app, ' +
  'create_routine, update_routine and log_workout can add and change routines and workouts. Nothing can be deleted. ' +
  'Confirm with the user before making changes.';

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, content-type, accept, mcp-protocol-version, mcp-session-id, last-event-id',
  'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id',
};

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS, ...headers } });

export const metadataUrl = (ctx: Ctx) => `${ctx.publicUrl}/.well-known/oauth-protected-resource`;

/** RFC 9728: hvor klienten logger inn. Where the client signs in. */
export function resourceMetadata(ctx: Ctx) {
  return {
    resource: ctx.publicUrl,
    authorization_servers: [ctx.authServer],
    bearer_methods_supported: ['header'],
    resource_name: 'RepGrade',
    resource_documentation: 'https://repgrade.app/',
  };
}

function unauthorized(ctx: Ctx, invalid: boolean) {
  const err = invalid ? ', error="invalid_token", error_description="The access token is invalid or expired"' : '';
  return json({ error: invalid ? 'invalid_token' : 'unauthorized' }, 401, {
    'WWW-Authenticate': `Bearer resource_metadata="${metadataUrl(ctx)}"${err}`,
  });
}

interface RpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const rpcError = (id: RpcRequest['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

export async function handle(req: Request, ctx: Ctx): Promise<Response> {
  const path = new URL(req.url).pathname;
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (path.endsWith('/.well-known/oauth-protected-resource')) return json(resourceMetadata(ctx));

  const token = /^Bearer\s+(.+)$/i.exec(req.headers.get('authorization') ?? '')?.[1]?.trim();
  if (!token) return unauthorized(ctx, false);
  let db: Db | null = null;
  try {
    db = await ctx.authenticate(token);
  } catch (e) {
    ctx.log?.('mcp: authenticate failed', e);
  }
  if (!db) return unauthorized(ctx, true);

  // Ingen strøm fra serveren (GET) og ingen økter å avslutte (DELETE). No server stream, no sessions.
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405, { Allow: 'POST, OPTIONS' });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(rpcError(null, -32700, 'Parse error'), 400);
  }
  const batch = Array.isArray(body);
  const messages = (batch ? body : [body]) as RpcRequest[];
  const replies = [];
  for (const m of messages) {
    const reply = await answer(m, db, ctx);
    if (reply) replies.push(reply);
  }
  // Bare varsler og svar: ingenting å svare på. Only notifications: nothing to answer.
  if (!replies.length) return new Response(null, { status: 202, headers: CORS });
  return json(batch ? replies : replies[0]);
}

async function answer(m: RpcRequest, db: Db, ctx: Ctx) {
  if (!m || typeof m !== 'object' || typeof m.method !== 'string') {
    // Svar fra klienten (på noe vi aldri spør om) ignoreres. Client responses are ignored.
    return m && typeof m === 'object' && 'id' in m && ('result' in m || 'error' in m) ? null : rpcError(null, -32600, 'Invalid Request');
  }
  const isNotification = m.id === undefined;
  if (isNotification) return null;
  const ok = (result: unknown) => ({ jsonrpc: '2.0', id: m.id, result });
  switch (m.method) {
    case 'initialize': {
      const asked = String(m.params?.protocolVersion ?? '');
      return ok({
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return ok({});
    case 'tools/list':
      return ok({ tools: TOOLS.map(({ run: _run, ...def }) => def) });
    case 'tools/call': {
      const name = String(m.params?.name ?? '');
      const tool = TOOLS.find((t) => t.name === name);
      if (!tool) return rpcError(m.id, -32602, `Unknown tool: ${name}`);
      const args = (m.params?.arguments ?? {}) as Record<string, unknown>;
      try {
        const result = await tool.run(args, db, ctx.now?.() ?? new Date(), ctx.newId ?? (() => crypto.randomUUID()));
        return ok({ content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result });
      } catch (e) {
        const msg = e instanceof ToolError ? e.message : 'Could not read the data. Try again in a moment.';
        if (!(e instanceof ToolError)) ctx.log?.(`mcp: ${name} failed`, e);
        return ok({ content: [{ type: 'text', text: msg }], isError: true });
      }
    }
    case 'resources/list':
      return ok({ resources: [] });
    case 'prompts/list':
      return ok({ prompts: [] });
    default:
      return rpcError(m.id, -32601, `Method not found: ${m.method}`);
  }
}

/** En feil brukeren/assistenten skal se, f.eks. en øvelse som ikke finnes. An error meant for the assistant. */
export class ToolError extends Error {}

// ---------- Øvelser og formatering ----------

const GROUP_EN: Record<string, string> = {
  Bryst: 'Chest',
  Rygg: 'Back',
  Skuldre: 'Shoulders',
  Biceps: 'Biceps',
  Triceps: 'Triceps',
  Underarmer: 'Forearms',
  Bein: 'Legs',
  Rumpe: 'Glutes',
  Mage: 'Core',
  Kondisjon: 'Cardio',
  Sport: 'Sport',
  Annet: 'Other',
};

interface ExInfo {
  id: string;
  name: string;
  /** Andre navn den kan søkes opp med (norsk navn for innebygde). Other names it matches. */
  alias?: string;
  group: string;
  kind: string;
  custom: boolean;
}

class Catalog {
  private map = new Map<string, ExInfo>();
  constructor(custom: ExerciseRow[]) {
    for (const [id, [en, nb, group, kind]] of Object.entries(BUILTIN)) {
      this.map.set(id, { id, name: en, alias: nb !== en ? nb : undefined, group: GROUP_EN[group] ?? group, kind, custom: false });
    }
    for (const e of custom) {
      this.map.set(e.id, {
        id: e.id,
        name: e.name,
        group: GROUP_EN[e.muscle_group] ?? e.muscle_group,
        kind: e.kind || 'weight',
        custom: true,
      });
    }
  }
  get(id: string): ExInfo {
    return this.map.get(id) ?? { id, name: 'Unknown exercise', group: 'Other', kind: 'weight', custom: true };
  }
  /**
   * Treff på navn. Standard: bare eksakte treff hvis det finnes noen, ellers alle som inneholder søket.
   * broad: alle som inneholder søket, eksakte først. Exact matches only if any, else substring; broad = all.
   */
  find(query: string, broad = false): ExInfo[] {
    const q = norm(query);
    if (!q) return [];
    const all = [...this.map.values()];
    const names = (e: ExInfo) => [e.name, e.alias ?? ''].map(norm).filter(Boolean);
    const exact = all.filter((e) => names(e).includes(q));
    if (exact.length && !broad) return exact;
    const words = q.split(' ');
    const partial = all.filter((e) => !exact.includes(e) && names(e).some((n) => words.every((w) => n.includes(w))));
    return [...exact, ...partial];
  }
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Avrunder til to desimaler og fjerner unødvendige nuller. Rounds to 2 decimals. */
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Beregnet 1RM etter Epley, som i appen (src/lib/calc.ts). */
export function estimate1RM(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  if (reps === 1) return weight;
  return weight * (1 + reps / 30);
}

const isWork = (s: SetRow) => !!s.completed_at && s.set_type !== 'warmup';
const TYPE_MARK: Record<string, string> = { warmup: ' (W)', drop: ' (D)', failure: ' (F)' };

/** Ett set som kort tekst etter øvelsestypen. One set as short text, by exercise kind. */
export function formatSet(s: SetRow, kind: string): string {
  const w = r2(Number(s.weight) || 0);
  const reps = Number(s.reps) || 0;
  const extra = w > 0 ? ` +${w}kg` : '';
  let text: string;
  switch (kind) {
    case 'bodyweight':
      text = `${reps} reps${extra}`;
      break;
    case 'time':
      text = `${reps}s${extra}`;
      break;
    case 'cardio':
      text = `${reps}min${s.distance_km ? ` ${r2(Number(s.distance_km))}km` : ''}`;
      break;
    case 'sport': {
      const stats = Object.entries(s.stats ?? {})
        .filter(([, v]) => v)
        .map(([k, v]) => `${v} ${k}`)
        .join(', ');
      text = `${reps}min${stats ? ` (${stats})` : ''}`;
      break;
    }
    default:
      text = `${w}kg×${reps}`;
  }
  return text + (TYPE_MARK[s.set_type] ?? '');
}

const day = (iso: string) => iso.slice(0, 10);
const minutes = (w: WorkoutRow) =>
  w.ended_at ? Math.max(0, Math.round((new Date(w.ended_at).getTime() - new Date(w.started_at).getTime()) / 60000)) : null;

// ---------- Argumenter ----------

const DATE_RE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/;
function dateArg(args: Record<string, unknown>, key: string, endOfDay = false): string | undefined {
  const v = args[key];
  if (v === undefined || v === null || v === '') return undefined;
  if (typeof v !== 'string' || !DATE_RE.test(v) || isNaN(new Date(v).getTime())) {
    throw new ToolError(`${key} must be a date like 2026-01-31`);
  }
  if (v.length === 10) return endOfDay ? `${v}T23:59:59.999Z` : `${v}T00:00:00.000Z`;
  return new Date(v).toISOString();
}
function intArg(args: Record<string, unknown>, key: string, def: number, max: number): number {
  const v = args[key];
  if (v === undefined || v === null) return def;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 1) throw new ToolError(`${key} must be a positive number`);
  return Math.min(Math.floor(n), max);
}
function textArg(args: Record<string, unknown>, key: string): string {
  const v = args[key];
  if (typeof v !== 'string' || !v.trim()) throw new ToolError(`${key} is required`);
  return v.trim().slice(0, 100);
}

// ---------- Verktøyene ----------

interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: Record<string, unknown>;
  run(args: Record<string, unknown>, db: Db, now: Date, newId: () => string): Promise<Record<string, unknown>>;
}

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const DATE_PROP = (what: string) => ({ type: 'string', description: `${what} (YYYY-MM-DD)` });
const noArgs = { type: 'object', properties: {}, additionalProperties: false };

/** Øktene med øvelser og sets, i formen verktøyene gir dem ut. Workouts with exercises and sets. */
async function workoutDetails(db: Db, workouts: WorkoutRow[], cat: Catalog) {
  if (!workouts.length) return [];
  const ids = workouts.map((w) => w.id);
  const [wes, sets] = await Promise.all([db.workoutExercises(ids), db.sets({ workoutIds: ids })]);
  return workouts.map((w) => {
    const exercises = wes
      .filter((we) => we.workout_id === w.id)
      .sort((a, b) => a.position - b.position)
      .map((we) => {
        const ex = cat.get(we.exercise_id);
        const done = sets.filter((s) => s.workout_exercise_id === we.id && s.completed_at).sort((a, b) => a.position - b.position);
        return {
          exercise: ex.name,
          muscle_group: ex.group,
          sets: done.map((s) => formatSet(s, ex.kind)),
          ...(ex.kind === 'weight' && done.some(isWork)
            ? { best_e1rm_kg: r2(Math.max(...done.filter(isWork).map((s) => estimate1RM(s.weight, s.reps)))) }
            : {}),
          ...(we.incline ? { incline_degrees: we.incline } : {}),
          ...(we.notes ? { notes: we.notes } : {}),
        };
      })
      .filter((e) => e.sets.length);
    const volume = sets
      .filter((s) => s.workout_id === w.id && isWork(s) && cat.get(s.exercise_id).kind === 'weight')
      .reduce((sum, s) => sum + s.weight * s.reps, 0);
    return {
      id: w.id,
      date: w.started_at,
      name: w.name,
      ...(minutes(w) !== null ? { duration_min: minutes(w) } : { unfinished: true }),
      volume_kg: Math.round(volume),
      ...(w.notes ? { notes: w.notes } : {}),
      exercises,
    };
  });
}

// ---------- Endringer ----------

const SYNC_NOTE = 'Saved. It shows in the RepGrade app the next time the app syncs (open the app).';

/** Endringer: ikke bare lesing, men aldri sletting. Changes: not read-only, never deletes. */
const WRITES = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

const ROUTINE_ITEMS = {
  type: 'array',
  minItems: 1,
  maxItems: 20,
  items: {
    type: 'object',
    properties: {
      exercise: { type: 'string', description: 'Exercise name, e.g. "bench press"' },
      sets: { type: 'integer', minimum: 1, maximum: 10, description: 'Target sets' },
      reps: { type: 'integer', minimum: 1, maximum: 100, description: 'Target reps (minutes for cardio)' },
      rest_seconds: { type: 'integer', minimum: 15, maximum: 600, default: 120 },
      notes: { type: 'string', description: 'A short note, e.g. "8–12 reps" (optional)' },
    },
    required: ['exercise', 'sets', 'reps'],
    additionalProperties: false,
  },
};

export const TOOLS: Tool[] = [
  {
    name: 'get_overview',
    title: 'Training overview',
    description:
      "A summary of the user's training: profile and goal, total workouts, workouts per week for the last 8 weeks, " +
      'the most trained exercises in the last 90 days and the latest workouts. Call this first for context.',
    inputSchema: noArgs,
    annotations: { title: 'Training overview', ...READ_ONLY },
    async run(_args, db, now) {
      const since90 = new Date(now.getTime() - 90 * 86400000).toISOString();
      const [profile, workouts, custom, recentSets, weights] = await Promise.all([
        db.profile(),
        db.workouts({}),
        db.exercises(),
        db.sets({ from: since90 }),
        db.bodyweights({}),
      ]);
      const cat = new Catalog(custom);
      // Uker regnes fra mandag. Weeks start on Monday.
      const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7)));
      const weeks = Array.from({ length: 8 }, (_, i) => {
        const start = new Date(monday.getTime() - i * 7 * 86400000);
        const end = new Date(start.getTime() + 7 * 86400000);
        const n = workouts.filter((w) => new Date(w.started_at) >= start && new Date(w.started_at) < end).length;
        return { week_starting: day(start.toISOString()), workouts: n };
      });
      const counts = new Map<string, { sessions: Set<string>; sets: number }>();
      for (const s of recentSets.filter(isWork)) {
        const c = counts.get(s.exercise_id) ?? { sessions: new Set(), sets: 0 };
        c.sessions.add(s.workout_id);
        c.sets++;
        counts.set(s.exercise_id, c);
      }
      const top = [...counts.entries()]
        .sort((a, b) => b[1].sessions.size - a[1].sessions.size || b[1].sets - a[1].sets)
        .slice(0, 10)
        .map(([id, c]) => ({ exercise: cat.get(id).name, sessions: c.sessions.size, work_sets: c.sets }));
      const latestWeight = [...weights].sort((a, b) => b.date.localeCompare(a.date))[0];
      return {
        units: 'kg',
        today: day(now.toISOString()),
        profile: profile
          ? {
              name: profile.name || undefined,
              goal: profile.goal,
              experience: profile.experience,
              weekly_target: profile.weekly_target,
              bodyweight_kg: latestWeight ? r2(Number(latestWeight.weight_kg)) : (profile.bodyweight_kg ?? undefined),
              height_cm: profile.height_cm ?? undefined,
              birth_year: profile.birth_year ?? undefined,
              sex: profile.sex ?? undefined,
            }
          : null,
        total_workouts: workouts.length,
        first_workout: workouts.length ? day(workouts[workouts.length - 1].started_at) : null,
        last_workout: workouts.length ? day(workouts[0].started_at) : null,
        workouts_per_week: weeks,
        top_exercises_90_days: top,
        latest_workouts: workouts.slice(0, 5).map((w) => ({ id: w.id, date: w.started_at, name: w.name })),
      };
    },
  },
  {
    name: 'list_workouts',
    title: 'List workouts',
    description:
      'Workouts newest first, each with its exercises and completed sets (weight×reps), duration and volume. ' +
      'Filter by date range. Use limit to get more (max 50).',
    inputSchema: {
      type: 'object',
      properties: {
        from: DATE_PROP('Earliest date'),
        to: DATE_PROP('Latest date'),
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 10, description: 'How many workouts (default 10)' },
      },
      additionalProperties: false,
    },
    annotations: { title: 'List workouts', ...READ_ONLY },
    async run(args, db) {
      const from = dateArg(args, 'from');
      const to = dateArg(args, 'to', true);
      const limit = intArg(args, 'limit', 10, 50);
      const [workouts, custom] = await Promise.all([db.workouts({ from, to, limit }), db.exercises()]);
      return { units: 'kg', workouts: await workoutDetails(db, workouts.slice(0, limit), new Catalog(custom)) };
    },
  },
  {
    name: 'get_workout',
    title: 'Get a workout',
    description: 'One workout by its id (from list_workouts or get_overview), with all exercises and sets.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'The workout id' } },
      required: ['id'],
      additionalProperties: false,
    },
    annotations: { title: 'Get a workout', ...READ_ONLY },
    async run(args, db) {
      const id = textArg(args, 'id');
      const [workouts, custom] = await Promise.all([db.workouts({ ids: [id] }), db.exercises()]);
      if (!workouts.length) throw new ToolError(`No workout with id ${id}`);
      const [workout] = await workoutDetails(db, workouts, new Catalog(custom));
      return { units: 'kg', workout };
    },
  },
  {
    name: 'get_exercise_history',
    title: 'Exercise history',
    description:
      'Every session of one exercise, newest first: date, sets, top weight, estimated 1RM and volume, plus all-time bests. ' +
      'The exercise is found by name in English or Norwegian (e.g. "bench press", "squat", "benkpress").',
    inputSchema: {
      type: 'object',
      properties: {
        exercise: { type: 'string', description: 'Exercise name, e.g. "bench press"' },
        from: DATE_PROP('Earliest date'),
        to: DATE_PROP('Latest date'),
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 20, description: 'How many sessions (default 20)' },
      },
      required: ['exercise'],
      additionalProperties: false,
    },
    annotations: { title: 'Exercise history', ...READ_ONLY },
    async run(args, db) {
      const query = textArg(args, 'exercise');
      const from = dateArg(args, 'from');
      const to = dateArg(args, 'to', true);
      const limit = intArg(args, 'limit', 20, 100);
      const cat = new Catalog(await db.exercises());
      const candidates = cat.find(query).slice(0, 25);
      if (!candidates.length) throw new ToolError(`No exercise matches "${query}". Try search_exercises.`);
      const sets = await db.sets({ exerciseIds: candidates.map((c) => c.id), from, to });
      const done = candidates.filter((c) => sets.some((s) => s.exercise_id === c.id));
      if (!done.length) {
        return {
          units: 'kg',
          exercise: candidates[0].name,
          sessions: [],
          note: 'The user has no logged sets of this exercise in that period.',
        };
      }
      const workoutIds = [...new Set(sets.map((s) => s.workout_id))];
      const workouts = new Map((await db.workouts({ ids: workoutIds })).map((w) => [w.id, w]));
      const results = done.slice(0, 3).map((ex) => {
        const mine = sets.filter((s) => s.exercise_id === ex.id && workouts.has(s.workout_id));
        const byWorkout = new Map<string, SetRow[]>();
        for (const s of mine) byWorkout.set(s.workout_id, [...(byWorkout.get(s.workout_id) ?? []), s]);
        const sessions = [...byWorkout.entries()]
          .map(([wid, ss]) => {
            const w = workouts.get(wid)!;
            const work = ss.filter(isWork);
            ss.sort((a, b) => a.position - b.position);
            return {
              date: w.started_at,
              workout: w.name,
              workout_id: w.id,
              sets: ss.map((s) => formatSet(s, ex.kind)),
              ...(ex.kind === 'weight' && work.length
                ? {
                    top_weight_kg: r2(Math.max(...work.map((s) => s.weight))),
                    best_e1rm_kg: r2(Math.max(...work.map((s) => estimate1RM(s.weight, s.reps)))),
                    volume_kg: Math.round(work.reduce((sum, s) => sum + s.weight * s.reps, 0)),
                  }
                : {}),
            };
          })
          .sort((a, b) => b.date.localeCompare(a.date));
        return {
          exercise: ex.name,
          muscle_group: ex.group,
          kind: ex.kind,
          total_sessions: sessions.length,
          ...(ex.kind === 'weight' ? { all_time: bests(mine, workouts) } : {}),
          sessions: sessions.slice(0, limit),
        };
      });
      return results.length === 1 ? { units: 'kg', ...results[0] } : { units: 'kg', matches: results };
    },
  },
  {
    name: 'get_personal_records',
    title: 'Personal records',
    description:
      'Personal records for each weight exercise the user has done: heaviest set, best estimated 1RM and most reps, ' +
      'with dates. Optionally only for exercises matching a name.',
    inputSchema: {
      type: 'object',
      properties: { exercise: { type: 'string', description: 'Only exercises matching this name (optional)' } },
      additionalProperties: false,
    },
    annotations: { title: 'Personal records', ...READ_ONLY },
    async run(args, db) {
      const cat = new Catalog(await db.exercises());
      let ids: string[] | undefined;
      if (typeof args.exercise === 'string' && args.exercise.trim()) {
        ids = cat
          .find(args.exercise)
          .filter((e) => e.kind === 'weight')
          .map((e) => e.id);
        if (!ids.length) throw new ToolError(`No weight exercise matches "${args.exercise}".`);
      }
      const sets = (await db.sets(ids ? { exerciseIds: ids } : {})).filter((s) => isWork(s) && cat.get(s.exercise_id).kind === 'weight');
      const workouts = new Map((await db.workouts({ ids: [...new Set(sets.map((s) => s.workout_id))] })).map((w) => [w.id, w]));
      const byExercise = new Map<string, SetRow[]>();
      for (const s of sets) if (workouts.has(s.workout_id)) byExercise.set(s.exercise_id, [...(byExercise.get(s.exercise_id) ?? []), s]);
      const records = [...byExercise.entries()]
        .map(([id, ss]) => ({ exercise: cat.get(id).name, sessions: new Set(ss.map((s) => s.workout_id)).size, ...bests(ss, workouts) }))
        .sort((a, b) => b.sessions - a.sessions)
        .slice(0, 80);
      return { units: 'kg', records };
    },
  },
  {
    name: 'list_routines',
    title: 'List routines',
    description: "The user's saved routines grouped by folder, in their order, with exercises, target sets×reps, rest and notes.",
    inputSchema: noArgs,
    annotations: { title: 'List routines', ...READ_ONLY },
    async run(_args, db) {
      const [routines, items, custom] = await Promise.all([db.routines(), db.routineExercises(), db.exercises()]);
      const cat = new Catalog(custom);
      const sorted = [...routines].sort((a, b) => (a.position ?? 1e9) - (b.position ?? 1e9) || a.name.localeCompare(b.name));
      const shape = (r: RoutineRow) => ({
        id: r.id,
        name: r.name,
        ...(r.notes ? { notes: r.notes } : {}),
        exercises: items
          .filter((i) => i.routine_id === r.id)
          .sort((a, b) => a.position - b.position)
          .map((i) => ({
            exercise: cat.get(i.exercise_id).name,
            sets: i.target_sets,
            reps: i.target_reps,
            rest_seconds: i.rest_seconds,
            ...(i.notes ? { notes: i.notes } : {}),
          })),
      });
      const folders: { folder: string; routines: ReturnType<typeof shape>[] }[] = [];
      for (const r of sorted.filter((r) => r.folder)) {
        const f = folders.find((x) => x.folder === r.folder) ?? folders[folders.push({ folder: r.folder!, routines: [] }) - 1];
        f.routines.push(shape(r));
      }
      return { folders, without_folder: sorted.filter((r) => !r.folder).map(shape) };
    },
  },
  {
    name: 'get_bodyweight',
    title: 'Bodyweight log',
    description: "The user's logged bodyweight (kg), oldest first. Only available if they chose to store body data in the cloud.",
    inputSchema: {
      type: 'object',
      properties: { from: DATE_PROP('Earliest date'), to: DATE_PROP('Latest date') },
      additionalProperties: false,
    },
    annotations: { title: 'Bodyweight log', ...READ_ONLY },
    async run(args, db) {
      const rows = await db.bodyweights({ from: dateArg(args, 'from'), to: dateArg(args, 'to', true) });
      return {
        units: 'kg',
        entries: [...rows]
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((b) => ({ date: day(b.date), weight_kg: r2(Number(b.weight_kg)) })),
      };
    },
  },
  {
    name: 'search_exercises',
    title: 'Search exercises',
    description: "Find exercises by name (English or Norwegian) among RepGrade's library and the user's own exercises.",
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Part of the name, e.g. "row" or "curl"' } },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: { title: 'Search exercises', ...READ_ONLY },
    async run(args, db) {
      const cat = new Catalog(await db.exercises());
      const found = cat.find(textArg(args, 'query'), true).slice(0, 30);
      return {
        exercises: found.map((e) => ({
          name: e.name,
          ...(e.alias ? { norwegian_name: e.alias } : {}),
          muscle_group: e.group,
          kind: e.kind,
          own: e.custom,
        })),
      };
    },
  },
  {
    name: 'create_routine',
    title: 'Create a routine',
    description:
      'Create a new routine (a saved workout plan) with exercises, target sets × reps and rest. Only works if the user ' +
      'has allowed changes in the RepGrade app. Exercises are matched by name in English or Norwegian. ' +
      'It shows in the app after the next sync.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Routine name, e.g. "Push A"' },
        folder: { type: 'string', description: 'Folder to put it in, e.g. "PPL" (optional)' },
        notes: { type: 'string', description: 'A short note (optional)' },
        exercises: ROUTINE_ITEMS,
      },
      required: ['name', 'exercises'],
      additionalProperties: false,
    },
    annotations: { title: 'Create a routine', ...WRITES },
    async run(args, db, now, newId) {
      await requireWrite(db);
      const name = textArg(args, 'name').slice(0, 60);
      const cat = new Catalog(await db.exercises());
      const items = routineItems(args.exercises, cat);
      const routines = await db.routines();
      const id = newId();
      const stamp = now.toISOString();
      const position = Math.max(-1, ...routines.map((r) => r.position ?? -1)) + 1;
      const folder = optText(args, 'folder', 40);
      await db.write('routines', [
        { id, name, notes: optText(args, 'notes', 200) ?? '', source: null, position, folder, updated_at: stamp, deleted: 0 },
      ]);
      await db.write(
        'routine_exercises',
        items.map((it, i) => ({ id: newId(), routine_id: id, ...it.row, position: i, updated_at: stamp, deleted: 0 })),
      );
      return { created: { id, name, folder, exercises: items.map((it) => it.summary) }, note: SYNC_NOTE };
    },
  },
  {
    name: 'update_routine',
    title: 'Change a routine',
    description:
      "Change one of the user's routines: rename it, move it to a folder, change its note, or replace its exercises " +
      '(the new list replaces the old one). Find the routine with list_routines. Only works if the user has allowed ' +
      'changes in the RepGrade app.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'The routine id (from list_routines)' },
        name: { type: 'string', description: 'New name (optional)' },
        folder: { type: 'string', description: 'New folder; an empty string removes it from its folder (optional)' },
        notes: { type: 'string', description: 'New note (optional)' },
        exercises: { ...ROUTINE_ITEMS, description: 'The full new list of exercises (optional; replaces the old list)' },
      },
      required: ['id'],
      additionalProperties: false,
    },
    annotations: { title: 'Change a routine', ...WRITES, destructiveHint: true },
    async run(args, db, now, newId) {
      await requireWrite(db);
      const id = textArg(args, 'id');
      const [routines, allItems, custom] = await Promise.all([db.routines(), db.routineExercises(), db.exercises()]);
      const routine = routines.find((r) => r.id === id);
      if (!routine) throw new ToolError(`No routine with id ${id}. Use list_routines to find it.`);
      const cat = new Catalog(custom);
      const items = args.exercises === undefined ? null : routineItems(args.exercises, cat);
      const stamp = now.toISOString();
      const folder = args.folder === undefined ? (routine.folder ?? null) : optText(args, 'folder', 40);
      const name = args.name === undefined ? routine.name : textArg(args, 'name').slice(0, 60);
      const notes = args.notes === undefined ? routine.notes : (optText(args, 'notes', 200) ?? '');
      // Endret av brukeren (via assistenten): ikke lenger en ferdig mal. Changed by the user: no longer a template.
      await db.write('routines', [{ ...routine, name, notes, folder, source: null, updated_at: stamp, deleted: 0 }]);
      if (items) {
        const old = allItems.filter((x) => x.routine_id === id && x.id);
        if (old.length)
          await db.write(
            'routine_exercises',
            old.map((x) => ({ ...x, updated_at: stamp, deleted: 1 })),
          );
        await db.write(
          'routine_exercises',
          items.map((it, i) => ({ id: newId(), routine_id: id, ...it.row, position: i, updated_at: stamp, deleted: 0 })),
        );
      }
      const shown = items
        ? items.map((it) => it.summary)
        : allItems
            .filter((x) => x.routine_id === id)
            .sort((a, b) => a.position - b.position)
            .map((x) => ({ exercise: cat.get(x.exercise_id).name, sets: x.target_sets, reps: x.target_reps }));
      return { updated: { id, name, folder, exercises: shown }, note: SYNC_NOTE };
    },
  },
  {
    name: 'log_workout',
    title: 'Log a workout',
    description:
      'Log a finished workout: name, date, duration and each exercise with its sets (weight in kg × reps). ' +
      'For cardio and sports, reps is minutes. Only works if the user has allowed changes in the RepGrade app.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Workout name, e.g. "Push A"' },
        date: { type: 'string', description: 'When it started (YYYY-MM-DD or an ISO date and time)' },
        duration_min: { type: 'integer', minimum: 1, maximum: 600, default: 60, description: 'How long it lasted (minutes)' },
        notes: { type: 'string', description: 'A short note (optional)' },
        exercises: {
          type: 'array',
          minItems: 1,
          maxItems: 20,
          items: {
            type: 'object',
            properties: {
              exercise: { type: 'string', description: 'Exercise name, e.g. "bench press"' },
              sets: {
                type: 'array',
                minItems: 1,
                maxItems: 30,
                items: {
                  type: 'object',
                  properties: {
                    weight_kg: { type: 'number', minimum: 0, maximum: 1000 },
                    reps: { type: 'integer', minimum: 0, maximum: 1000 },
                    type: { type: 'string', enum: ['normal', 'warmup', 'drop', 'failure'], default: 'normal' },
                  },
                  required: ['reps'],
                  additionalProperties: false,
                },
              },
            },
            required: ['exercise', 'sets'],
            additionalProperties: false,
          },
        },
      },
      required: ['name', 'date', 'exercises'],
      additionalProperties: false,
    },
    annotations: { title: 'Log a workout', ...WRITES },
    async run(args, db, now, newId) {
      await requireWrite(db);
      const name = textArg(args, 'name').slice(0, 60);
      const start = dateArg(args, 'date');
      if (!start) throw new ToolError('date is required');
      // Dato uten klokkeslett: midt på dagen, så den havner på riktig dag. A date alone: midday.
      const startedAt = typeof args.date === 'string' && args.date.length === 10 ? `${args.date}T12:00:00.000Z` : start;
      if (new Date(startedAt).getTime() > now.getTime() + 86400000) throw new ToolError('The workout cannot be in the future.');
      const minutesLong = intArg(args, 'duration_min', 60, 600);
      const endedAt = new Date(new Date(startedAt).getTime() + minutesLong * 60000).toISOString();
      const list = args.exercises;
      if (!Array.isArray(list) || !list.length || list.length > 20) throw new ToolError('exercises must be a list of 1–20 exercises');
      const cat = new Catalog(await db.exercises());
      const stamp = now.toISOString();
      const workoutId = newId();
      const wes: Record<string, unknown>[] = [];
      const setRows: Record<string, unknown>[] = [];
      const summary: { exercise: string; sets: string[] }[] = [];
      list.forEach((raw, i) => {
        const e = (raw ?? {}) as Record<string, unknown>;
        const ex = findExercise(cat, e.exercise);
        const sets = e.sets;
        if (!Array.isArray(sets) || !sets.length || sets.length > 30) throw new ToolError(`${ex.name}: sets must be a list of 1–30 sets`);
        const weId = newId();
        wes.push({
          id: weId,
          workout_id: workoutId,
          exercise_id: ex.id,
          position: i,
          rest_seconds: 120,
          notes: '',
          target_reps: null,
          updated_at: stamp,
          deleted: 0,
        });
        const shown: string[] = [];
        sets.forEach((rs, j) => {
          const st = (rs ?? {}) as Record<string, unknown>;
          const weight = numIn(st.weight_kg ?? 0, 0, 1000, `${ex.name}: weight_kg`);
          const reps = Math.round(numIn(st.reps, 0, 1000, `${ex.name}: reps`));
          const type = ['normal', 'warmup', 'drop', 'failure'].includes(String(st.type)) ? String(st.type) : 'normal';
          setRows.push({
            id: newId(),
            workout_exercise_id: weId,
            workout_id: workoutId,
            exercise_id: ex.id,
            position: j,
            weight: r2(weight),
            reps,
            set_type: type,
            completed_at: endedAt,
            updated_at: stamp,
            deleted: 0,
          });
          shown.push(formatSet({ weight, reps, set_type: type, completed_at: endedAt } as SetRow, ex.kind));
        });
        summary.push({ exercise: ex.name, sets: shown });
      });
      await db.write('workouts', [
        {
          id: workoutId,
          name,
          started_at: startedAt,
          ended_at: endedAt,
          notes: optText(args, 'notes', 500) ?? '',
          routine_id: null,
          updated_at: stamp,
          deleted: 0,
        },
      ]);
      await db.write('workout_exercises', wes);
      await db.write('sets', setRows);
      return { logged: { id: workoutId, name, date: startedAt, duration_min: minutesLong, exercises: summary }, note: SYNC_NOTE };
    },
  },
];

async function requireWrite(db: Db) {
  if (!(await db.canWrite())) {
    throw new ToolError(
      'Changes are turned off. The user can allow them in the RepGrade app under Profile → Settings → Claude and ChatGPT.',
    );
  }
}

/** Øvelsen med dette navnet. Flere treff: det første eksakte; ingen: forslag. The exercise with this name. */
function findExercise(cat: Catalog, raw: unknown): ExInfo {
  if (typeof raw !== 'string' || !raw.trim()) throw new ToolError('Each exercise needs a name');
  const hits = cat.find(raw.trim());
  if (hits.length) return hits[0];
  const close = cat
    .find(raw.trim().split(/\s+/)[0] ?? '', true)
    .slice(0, 5)
    .map((e) => e.name);
  throw new ToolError(
    `No exercise called "${raw.trim()}".${close.length ? ` Did you mean: ${close.join(', ')}?` : ''} Use search_exercises.`,
  );
}

function numIn(v: unknown, min: number, max: number, what: string): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new ToolError(`${what} must be between ${min} and ${max}`);
  return n;
}

function optText(args: Record<string, unknown>, key: string, max: number): string | null {
  const v = args[key];
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') throw new ToolError(`${key} must be text`);
  return v.trim().slice(0, max) || null;
}

/** Rutinens øvelser, sjekket. The routine's exercises, validated. */
function routineItems(raw: unknown, cat: Catalog) {
  if (!Array.isArray(raw) || !raw.length || raw.length > 20) throw new ToolError('exercises must be a list of 1–20 exercises');
  return raw.map((r) => {
    const e = (r ?? {}) as Record<string, unknown>;
    const ex = findExercise(cat, e.exercise);
    const sets = Math.round(numIn(e.sets, 1, 10, `${ex.name}: sets`));
    const reps = Math.round(numIn(e.reps, 1, 100, `${ex.name}: reps`));
    const rest = Math.round(numIn(e.rest_seconds ?? 120, 15, 600, `${ex.name}: rest_seconds`));
    const notes = typeof e.notes === 'string' ? e.notes.trim().slice(0, 200) : '';
    return {
      row: { exercise_id: ex.id, target_sets: sets, target_reps: reps, rest_seconds: rest, notes },
      summary: { exercise: ex.name, sets, reps, rest_seconds: rest, ...(notes ? { notes } : {}) },
    };
  });
}

/** Beste set på tre måter, med dato. Best set three ways, with dates. */
function bests(sets: SetRow[], workouts: Map<string, WorkoutRow>) {
  const work = sets.filter(isWork);
  if (!work.length) return {};
  const when = (s: SetRow) => day(workouts.get(s.workout_id)?.started_at ?? s.completed_at ?? '');
  const pick = (score: (s: SetRow) => number) => work.reduce((best, s) => (score(s) > score(best) ? s : best));
  const heavy = pick((s) => s.weight * 1000 + s.reps);
  const e1 = pick((s) => estimate1RM(s.weight, s.reps));
  const reps = pick((s) => s.reps * 1000 + s.weight);
  return {
    heaviest: { set: `${r2(heavy.weight)}kg×${heavy.reps}`, date: when(heavy) },
    best_e1rm: { kg: r2(estimate1RM(e1.weight, e1.reps)), set: `${r2(e1.weight)}kg×${e1.reps}`, date: when(e1) },
    most_reps: { set: `${r2(reps.weight)}kg×${reps.reps}`, date: when(reps) },
  };
}

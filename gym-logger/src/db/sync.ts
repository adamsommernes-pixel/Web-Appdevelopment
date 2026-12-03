import { reportError } from '../lib/errorReport';
import { withReconnect } from './connection';
import { useEffect, useSyncExternalStore } from 'react';
import { liveQuery } from 'dexie';
import { db } from './dexie';
import { SYNCED_TABLES, type Row, type SyncedTable } from './types';
import { clampFuture, normalizeRemote, remoteWins } from './merge';
import { rekey } from './rekey';
import { ownId } from './ownIds';
import { supabase } from '../lib/supabase';
import { t } from '../i18n';
import { cloudPayload, fitIntegers, hasHealthConsent, keepLocalSensitive, SENSITIVE_TABLES } from './consent';

// ---------- Status (enkel global store) ----------

export interface SyncStatus {
  state: 'disabled' | 'signed-out' | 'idle' | 'syncing' | 'offline' | 'error';
  lastSync: string | null;
  error: string | null;
  pending: number;
}

let status: SyncStatus = { state: supabase ? 'signed-out' : 'disabled', lastSync: null, error: null, pending: 0 };
const listeners = new Set<() => void>();
function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  listeners.forEach((l) => l());
}
export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
  );
}

// ---------- Push / pull ----------

const PAGE = 500;
const table = (t: SyncedTable) => db.table<Row & Record<string, unknown>, string>(t);

/** Samtykke til kroppsdata i skyen, lest fra den lokale profilen. */
async function consentFor(userId: string) {
  return hasHealthConsent(await db.profiles.get(userId));
}

/** Det synken trenger av Supabase-klienten (egen type, så den kan testes uten nett). */
export interface Upserter {
  from(table: string): {
    upsert(rows: unknown[], opts: { onConflict: string }): PromiseLike<{ error: { message: string; code?: string } | null }>;
  };
}

/**
 * Nektet fordi id-en allerede tilhører en annen bruker. Før 017: sikkerhetsregelen «own rows» (row-level security).
 * Fase 1 av 017: nøkkelen er (user_id, id), men id er fortsatt unik for eldre apper (indeksen «<tabell>_id_key»).
 * Etter fase 2 kan to brukere ha samme id, og dette skjer ikke lenger.
 */
export const isForeignId = (e: { message: string; code?: string }) =>
  /row-level security/i.test(e.message) || (e.code === '23505' && /unique constraint "\w+_id_key"/i.test(e.message));

/**
 * Tabeller som kom i en ny migrasjon (021: kaloridagbok). Finnes de ikke i Supabase ennå, hoppes de over
 * (radene blir liggende som ikke synket), så resten av synken virker til migrasjonen er kjørt.
 * Tables from a newer migration: skipped while missing on the server, so the rest keeps syncing.
 */
export const OPTIONAL_TABLES: SyncedTable[] = ['food_entries'];
export const isMissingTable = (e: { message: string; code?: string }) =>
  e.code === 'PGRST205' || e.code === '42P01' || /could not find the table|relation .* does not exist/i.test(e.message);
const skippable = (t: SyncedTable, e: { message: string; code?: string }) => OPTIONAL_TABLES.includes(t) && isMissingTable(e);

/** Hver bruker har sine egne id-er: nøkkelen i skyen er (user_id, id) fra 017. */
export const CONFLICT_KEY = 'user_id,id';

/**
 * Sender lokale endringer. Innebygde øvelser sendes aldri (samme id for alle). Nekter databasen en rad fordi
 * id-en tilhører en annen bruker (f.eks. to som importerte samme øvelse fra Hevy før id-ene ble merket),
 * får raden en egen id lokalt (rekey) og sendes på nytt. Gir antall rader som ble reparert.
 */
export async function pushWith(client: Upserter, userId: string): Promise<number> {
  const consent = await consentFor(userId);
  await db.exercises
    .where('dirty')
    .equals(1)
    .filter((e) => !e.custom)
    .modify({ dirty: 0 });
  let repaired = 0;
  // Rader databasen avviste (hoppet over). Rapporteres én gang etter synken. Rows the database rejected.
  const rejected: string[] = [];
  for (let pass = 0; pass < 3; pass++) {
    let fixed = 0;
    for (const t of SYNCED_TABLES) {
      // Uten samtykke blir kroppsvekt-loggen liggende lokalt (fortsatt markert som ikke synket).
      if (!consent && SENSITIVE_TABLES.includes(t)) continue;
      const rows = await table(t).where('dirty').equals(1).toArray();
      const payloadOf = ({ dirty: _dirty, ...r }: Row & Record<string, unknown>) => {
        const p = cloudPayload(t, fitIntegers(t, r as Record<string, unknown>), consent);
        return p === null ? null : { ...p, updated_at: clampFuture(String(p.updated_at)), user_id: userId };
      };
      for (let i = 0; i < rows.length; i += PAGE) {
        const chunk = rows.slice(i, i + PAGE);
        const payload = chunk.map(payloadOf).filter((r) => r !== null);
        let sent = chunk;
        const { error } = await client.from(t).upsert(payload, { onConflict: CONFLICT_KEY });
        if (error && skippable(t, error)) break;
        if (error) {
          if (t === 'profiles' || !(isForeignId(error) || isBadRow(error))) throw new Error(`${t}: ${error.message}`);
          // Send én og én: rader som tilhører andre får egne id-er, og en rad databasen avviser (f.eks. et
          // altfor stort tall) hoppes over, så resten kommer fram. Den blir liggende som ikke synket.
          // One by one: foreign ids are rekeyed, and a row the database rejects is skipped so the rest arrive.
          sent = [];
          for (const r of chunk) {
            const p = payloadOf(r);
            if (p === null) {
              sent.push(r);
              continue;
            }
            const res = await client.from(t).upsert([p], { onConflict: CONFLICT_KEY });
            if (!res.error) sent.push(r);
            else if (isForeignId(res.error) && (await rekey(t, r.id, ownId(r.id, userId)))) fixed++;
            else if (isBadRow(res.error)) rejected.push(`${t}: ${res.error.message}`);
            else throw new Error(`${t}: ${res.error.message}`);
          }
        }
        // Fjern dirty bare hvis raden ikke er endret igjen mens vi sendte.
        await db.transaction('rw', table(t), async () => {
          for (const r of sent) {
            const cur = await table(t).get(r.id);
            if (cur && cur.updated_at === r.updated_at) await table(t).put({ ...cur, dirty: 0 });
          }
        });
      }
    }
    repaired += fixed;
    // Reparerte rader (og det som peker på dem) er endret: send en gang til.
    if (!fixed) break;
  }
  if (rejected.length) {
    reportError(new Error(`${rejected.length} rad(er) avvist: ${rejected[0]}`), 'sync');
  }
  return repaired;
}

/**
 * Databasen avviser selve raden (ugyldig verdi, f.eks. et tall utenfor integer, eller en regel i en sjekk),
 * ikke forbindelsen. Postgres-koder 22xxx (dataunntak) og 23502/23514 (påkrevd felt, sjekk).
 * The database rejected the row itself (bad value or failed check), not the connection.
 */
export const isBadRow = (e: { message: string; code?: string }) =>
  (!!e.code && (e.code.startsWith('22') || e.code === '23502' || e.code === '23514')) ||
  /out of range|invalid input syntax|violates check constraint|violates not-null constraint/i.test(e.message);

const push = (userId: string) => pushWith(supabase as unknown as Upserter, userId);

/**
 * Beskjeder til gamle app-versjoner, lagt inn som rader i skyen (f.eks. rutinen «⚠️ Moved to repgrade.app»
 * som vises i appen på den gamle github.io-adressen, som ikke kan oppdateres). Denne versjonen viser dem aldri.
 */
export const isServerNotice = (t: string, id: unknown) => t === 'routines' && typeof id === 'string' && id.startsWith('notice-');

async function pull(userId: string) {
  const consent = await consentFor(userId);
  for (const t of SYNCED_TABLES) {
    const cursorKey = `pull:${userId}:${t}`;
    let cursor = ((await db.kv.get(cursorKey))?.value as { at: string; id: string } | undefined) ?? {
      at: '1970-01-01T00:00:00Z',
      id: '',
    };
    for (;;) {
      const { data, error } = await supabase!
        .from(t)
        .select('*')
        .or(`server_updated_at.gt."${cursor.at}",and(server_updated_at.eq."${cursor.at}",id.gt."${cursor.id}")`)
        .order('server_updated_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(PAGE);
      if (error && skippable(t, error)) break;
      if (error) throw new Error(`${t}: ${error.message}`);
      if (!data?.length) break;
      await db.transaction('rw', table(t), db.kv, async () => {
        for (const raw of data) {
          const remote = normalizeRemote(raw as Row & Record<string, unknown>);
          if (isServerNotice(t, remote.id)) {
            await table(t).delete(remote.id);
            continue;
          }
          const local = await table(t).get(remote.id);
          if (remoteWins(local, remote)) {
            const merged = t === 'profiles' ? keepLocalSensitive(remote, local, consent) : remote;
            await table(t).put({ ...merged, dirty: 0 });
          }
        }
        const last = data[data.length - 1] as { server_updated_at: string; id: string };
        cursor = { at: last.server_updated_at, id: last.id };
        await db.kv.put({ key: cursorKey, value: cursor });
      });
      if (data.length < PAGE) break;
    }
  }
}

async function countPending() {
  const user = supabase ? (await supabase.auth.getSession()).data.session?.user : undefined;
  const consent = user ? await consentFor(user.id) : true;
  let n = 0;
  for (const t of SYNCED_TABLES) {
    if (!consent && SENSITIVE_TABLES.includes(t)) continue;
    n += await table(t).where('dirty').equals(1).count();
  }
  return n;
}

/** Gir samtykke: kroppsvekt-loggen, kaloridagboka og profilfeltene lastes opp ved neste synk. */
export async function grantHealthConsent(userId: string) {
  const now = new Date().toISOString();
  await db.transaction('rw', db.profiles, db.bodyweights, db.food_entries, async () => {
    const p = await db.profiles.get(userId);
    if (p) await db.profiles.put({ ...p, health_consent_at: now, updated_at: now, dirty: 1 });
    await db.bodyweights.toCollection().modify({ dirty: 1 });
    await db.food_entries.toCollection().modify({ dirty: 1 });
  });
  void syncNow();
}

/**
 * Trekker samtykket: sletter kroppsvekt-loggen og kaloridagboka i skyen og tømmer de sensitive profilfeltene der.
 * Dataene blir liggende på telefonen.
 */
export async function withdrawHealthConsent(userId: string) {
  const now = new Date().toISOString();
  const p = await db.profiles.get(userId);
  if (p) await db.profiles.put({ ...p, health_consent_at: null, updated_at: now, dirty: 1 });
  if (supabase) {
    const { error } = await supabase.from('bodyweights').delete().eq('user_id', userId);
    if (error) throw new Error(error.message);
    const food = await supabase.from('food_entries').delete().eq('user_id', userId);
    if (food.error && !isMissingTable(food.error)) throw new Error(food.error.message);
    await syncNow(); // sender profilen uten de sensitive feltene
  }
}

let running: Promise<void> | null = null;

/** Gjør vanlige oppsettsfeil i Supabase forståelige. */
export function friendlySyncError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('does not exist') || m.includes('could not find the') || m.includes('schema cache')) {
    return t(
      'Databasen er ikke satt opp. Kjør supabase/setup.sql i Supabase → SQL Editor.',
      'The database is not set up. Run supabase/setup.sql in Supabase → SQL Editor.',
    );
  }
  if (m.includes('jwt') || m.includes('invalid api key') || m.includes('no api key')) {
    return t('Feil Supabase-nøkkel. Sjekk VITE_SUPABASE_ANON_KEY.', 'Wrong Supabase key. Check VITE_SUPABASE_ANON_KEY.');
  }
  if (m.includes('row-level security') || m.includes('permission denied')) {
    return t(
      'Tilgang nektet av databasen. Kjør supabase/setup.sql på nytt.',
      'Access denied by the database. Run supabase/setup.sql again.',
    );
  }
  return message;
}

/** Sender lokale endringer og henter nye fra skyen. Trygg å kalle ofte. */
export function syncNow(): Promise<void> {
  if (!supabase) return Promise.resolve();
  if (running) return running;
  running = (async () => {
    try {
      const { data } = await supabase!.auth.getSession();
      const user = data.session?.user;
      if (!user) return setStatus({ state: 'signed-out' });
      if (!navigator.onLine) return setStatus({ state: 'offline' });
      setStatus({ state: 'syncing', error: null });
      // Én ny runde hvis iOS har stengt databasen på telefonen. One retry if iOS closed the local database.
      await withReconnect(async () => {
        await push(user.id);
        await pull(user.id);
      });
      setStatus({ state: 'idle', lastSync: new Date().toISOString(), pending: await countPending() });
    } catch (e) {
      reportError(e, 'sync');
      setStatus({ state: navigator.onLine ? 'error' : 'offline', error: friendlySyncError(e instanceof Error ? e.message : String(e)) });
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Synker ved oppstart, innlogging, når nettet kommer tilbake, når appen åpnes igjen og kort tid etter endringer. */
export function useAutoSync(enabled: boolean) {
  useEffect(() => {
    if (!supabase || !enabled) return;
    void syncNow();
    const { data: auth } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') void syncNow();
      if (event === 'SIGNED_OUT') setStatus({ state: 'signed-out' });
    });
    const onOnline = () => void syncNow();
    const onVisible = () => document.visibilityState === 'visible' && void syncNow();
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);

    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = liveQuery(countPending).subscribe((n) => {
      setStatus({ pending: n });
      if (n > 0) {
        clearTimeout(timer);
        timer = setTimeout(() => void syncNow(), 4000);
      }
    });
    const interval = setInterval(() => void syncNow(), 5 * 60 * 1000);
    return () => {
      auth.subscription.unsubscribe();
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
      sub.unsubscribe();
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [enabled]);
}

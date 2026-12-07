// «Støtt RepGrade»: henter månedens kostnader og gaver fra serveren (support_status i 028_support.sql)
// og husker siste svar på enheten, så baren vises også uten nett. Ingen personer, bare summer.
// Voluntary support: this month's costs and Ko-fi gifts from the server, cached on the device.
import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/dexie';
import { supabase } from './supabase';

export interface SupportStatus {
  /** Første dag i måneden, YYYY-MM-DD. */
  month: string;
  costs_nok: number;
  income_nok: number;
  supporters: number;
  kofi_url: string | null;
  updated_at: string | null;
}

const CACHE = 'support-status';
/** Hent på nytt når siden åpnes, men ikke oftere enn dette. Refetch at most this often. */
const FRESH_MS = 5 * 60 * 1000;
let lastFetch = 0;

/** Leser serverens svar trygt; null hvis noe er feil. Parses the server's answer defensively. */
export function toStatus(raw: unknown): SupportStatus | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const n = (v: unknown) => {
    const x = Number(v);
    return Number.isFinite(x) && x >= 0 ? x : 0;
  };
  const url = typeof r.kofi_url === 'string' && /^https:\/\/ko-fi\.com\/[A-Za-z0-9_]+\/?$/.test(r.kofi_url) ? r.kofi_url : null;
  return {
    month: typeof r.month === 'string' ? r.month : '',
    costs_nok: n(r.costs_nok),
    income_nok: n(r.income_nok),
    supporters: Math.round(n(r.supporters)),
    kofi_url: url,
    updated_at: typeof r.updated_at === 'string' ? r.updated_at : null,
  };
}

export interface SupportSummary {
  costs: number;
  income: number;
  /** Andel dekket, 0–1 (kan være over 1 når det er mer enn nok). Share covered. */
  covered: number;
  /** Hvor mye som mangler denne måneden (0 når dekket). What is still missing. */
  missing: number;
  done: boolean;
}

export function summarize(s: Pick<SupportStatus, 'costs_nok' | 'income_nok'>): SupportSummary {
  const costs = Math.max(0, s.costs_nok);
  const income = Math.max(0, s.income_nok);
  const covered = costs > 0 ? income / costs : income > 0 ? 1 : 0;
  return { costs, income, covered, missing: Math.max(0, costs - income), done: costs > 0 && income >= costs };
}

/** Er svaret fra en tidligere måned? Da er summene ikke lenger riktige. Is a cached answer from an old month? */
export function isStale(s: SupportStatus, now = new Date()): boolean {
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return !s.month.startsWith(ym);
}

/**
 * Testtall uten server: localStorage «repgrade-support-fake» = JSON som support_status svarer.
 * Brukes av e2e-testene og skjermbildene. Ekte brukere har den aldri. Fake status for tests and screenshots.
 */
const FAKE = 'repgrade-support-fake';
function fakeStatus(): SupportStatus | null {
  try {
    const raw = localStorage.getItem(FAKE);
    return raw ? toStatus(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export async function refreshSupport(force = false): Promise<void> {
  const fake = fakeStatus();
  if (fake) return void (await db.kv.put({ key: CACHE, value: fake }));
  if (!supabase) return;
  if (!force && Date.now() - lastFetch < FRESH_MS) return;
  lastFetch = Date.now();
  try {
    const { data, error } = await supabase.rpc('support_status');
    if (error) return;
    const s = toStatus(data);
    if (s) await db.kv.put({ key: CACHE, value: s });
  } catch {
    /* uten nett: bruk det vi har */
  }
}

/**
 * Månedens status, eller null når støtte ikke er satt opp (ingen Ko-fi-lenke), appen er i lokal modus,
 * eller vi bare har tall fra en tidligere måned. This month's status, or null when there is nothing to show.
 */
export function useSupport(): SupportStatus | null {
  useEffect(() => void refreshSupport(), []);
  const s = useLiveQuery(async () => toStatus((await db.kv.get(CACHE))?.value), [], null);
  if ((!supabase && !fakeStatus()) || !s || !s.kofi_url || isStale(s)) return null;
  return s;
}

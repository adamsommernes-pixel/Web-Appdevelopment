// Utestengt fra Sosialt: hentes fra serveren, sjekkes på nytt jevnlig, og utløper av seg selv.
// Banned from Social: fetched from the server, re-checked regularly, and expires by itself.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { social } from './index';
import type { SocialBan } from './types';
import { t } from '../i18n';

let current: SocialBan | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Utestengingen hvis den gjelder nå (uten sluttdato, eller sluttdato fram i tid). The ban if it applies now. */
export function activeBan(ban: SocialBan | null | undefined, now = Date.now()): SocialBan | null {
  if (!ban) return null;
  return ban.until === null || Date.parse(ban.until) > now ? ban : null;
}

/** Henter utestengingen fra serveren. Feil (f.eks. uten nett): behold det vi visste. Fetches the ban. */
export async function refreshBan(): Promise<void> {
  const b = social();
  if (!b) return;
  try {
    const next = await b.myBan();
    if (JSON.stringify(next) !== JSON.stringify(current)) {
      current = next;
      emit();
    }
  } catch {
    // Uten nett: vis det vi sist visste. Offline: keep what we last knew.
  }
}

export function resetBan() {
  current = null;
  emit();
}

const RECHECK_MS = 5 * 60_000;

/**
 * Utestengingen som gjelder nå, eller null. Sjekker serveren ved start, når appen kommer fram igjen og hvert
 * femte minutt, og slipper av seg selv når tiden er ute. The ban in force now, or null.
 */
export function useSocialBan(): SocialBan | null {
  const ban = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    void refreshBan();
    const onShow = () => document.visibilityState === 'visible' && void refreshBan();
    document.addEventListener('visibilitychange', onShow);
    const id = setInterval(() => void refreshBan(), RECHECK_MS);
    return () => {
      document.removeEventListener('visibilitychange', onShow);
      clearInterval(id);
    };
  }, []);
  // Tikk hvert minutt, så nedtellingen og utløpet oppdateres. Tick every minute for the countdown and expiry.
  useEffect(() => {
    if (!ban) return;
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, [ban]);
  return activeBan(ban, now);
}

/** Tiden som er igjen, f.eks. «6 dager og 23 timer». Permanent: null. Time left, e.g. "6 days and 23 hours". */
export function timeLeft(until: string | null, now = Date.now()): string | null {
  if (until === null) return null;
  const min = Math.max(0, Math.ceil((Date.parse(until) - now) / 60_000));
  const days = Math.floor(min / 1440);
  const hours = Math.floor((min % 1440) / 60);
  const mins = min % 60;
  const d = (n: number) => t(`${n} ${n === 1 ? 'dag' : 'dager'}`, `${n} ${n === 1 ? 'day' : 'days'}`);
  const h = (n: number) => t(`${n} ${n === 1 ? 'time' : 'timer'}`, `${n} ${n === 1 ? 'hour' : 'hours'}`);
  const m = (n: number) => t(`${n} min`, `${n} min`);
  const and = t(' og ', ' and ');
  if (days > 0) return hours > 0 ? d(days) + and + h(hours) : d(days);
  if (hours > 0) return mins > 0 ? h(hours) + and + m(mins) : h(hours);
  if (mins > 0) return m(mins);
  return t('under ett minutt', 'less than a minute');
}

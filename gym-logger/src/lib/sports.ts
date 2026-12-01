// Ballsport: hver sport har sin egen statistikk. Den første er hovedtallet som vises i set-raden.
// Ball sports: each sport has its own stats. The first one is the main number shown in the set row.
import { t } from '../i18n';

export interface SportStat {
  key: string;
  nb: string;
  en: string;
}

const stat = (key: string, nb: string, en: string): SportStat => ({ key, nb, en });
const GOALS = stat('goals', 'Mål', 'Goals');
const ASSISTS = stat('assists', 'Målgivende', 'Assists');
const POINTS = stat('points', 'Poeng', 'Points');

/** Statistikk per innebygd sport, etter øvelses-id. */
export const SPORT_STATS: Record<string, SportStat[]> = {
  'ex-fotball': [GOALS, ASSISTS],
  'ex-basketball': [POINTS, stat('rebounds', 'Returer', 'Rebounds'), stat('assists', 'Assists', 'Assists')],
  'ex-handball': [GOALS, ASSISTS, stat('saves', 'Redninger', 'Saves')],
  'ex-volleyball': [POINTS, stat('aces', 'Serveess', 'Aces'), stat('blocks', 'Blokkeringer', 'Blocks')],
  'ex-ishockey': [GOALS, ASSISTS],
  'ex-innebandy': [GOALS, ASSISTS],
  'ex-tennis': [stat('sets_won', 'Sett vunnet', 'Sets won'), stat('games_won', 'Game vunnet', 'Games won')],
  'ex-padel': [stat('sets_won', 'Sett vunnet', 'Sets won'), stat('games_won', 'Game vunnet', 'Games won')],
};

/** Statistikken for en sport. Egne sporter får poeng. */
export const sportStats = (exerciseId: string): SportStat[] => SPORT_STATS[exerciseId] ?? [POINTS];

export const statLabel = (s: SportStat) => t(s.nb, s.en);

/** Rydder statistikk: bare hele tall over 0, høyst 999. Tomt blir null. */
export function cleanStats(stats: Record<string, number> | null | undefined): Record<string, number> | null {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(stats ?? {})) {
    const n = Math.min(999, Math.round(v));
    if (Number.isFinite(n) && n > 0) out[k] = n;
  }
  return Object.keys(out).length ? out : null;
}

/** «2 mål · 1 målgivende». Tomt når ingenting er logget. */
export function formatStats(exerciseId: string, stats: Record<string, number> | null | undefined): string {
  if (!stats) return '';
  return sportStats(exerciseId)
    .filter((s) => (stats[s.key] ?? 0) > 0)
    .map((s) => `${stats[s.key]} ${statLabel(s).toLowerCase()}`)
    .join(' · ');
}

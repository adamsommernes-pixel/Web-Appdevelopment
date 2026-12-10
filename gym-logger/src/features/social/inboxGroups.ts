import { startOfDay, startOfWeek } from '../../lib/range';
import { t } from '../../i18n';

export type InboxGroup = 'today' | 'week' | 'earlier';

/**
 * Deler varslene i «I dag», «Denne uka» og «Tidligere», i samme rekkefølge som de kom. Tomme grupper tas bort.
 * Splits notifications into Today, This week and Earlier, keeping their order. Empty groups are left out.
 */
export function groupByWhen<T extends { created_at: string }>(items: T[], now = Date.now()): { key: InboxGroup; items: T[] }[] {
  const day = startOfDay(now);
  const week = startOfWeek(now);
  const groups: Record<InboxGroup, T[]> = { today: [], week: [], earlier: [] };
  for (const n of items) {
    const ms = Date.parse(n.created_at);
    groups[ms >= day ? 'today' : ms >= week ? 'week' : 'earlier'].push(n);
  }
  return (['today', 'week', 'earlier'] as const).filter((k) => groups[k].length).map((key) => ({ key, items: groups[key] }));
}

export const groupTitle = (k: InboxGroup) =>
  k === 'today' ? t('I dag', 'Today') : k === 'week' ? t('Denne uka', 'This week') : t('Tidligere', 'Earlier');

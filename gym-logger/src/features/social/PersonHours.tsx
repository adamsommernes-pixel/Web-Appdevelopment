import { useEffect, useMemo, useState } from 'react';
import { BarTrend } from '../../components/charts';
import { StatCard } from '../../components/StatCard';
import { social } from '../../social';
import { startOfWeek, weeklyAverage, weeklyHours } from '../../lib/range';
import { num } from '../../lib/format';
import { t } from '../../i18n';

const WEEKS = 13;
const hours = (min: number) => `${num(min / 60, 1)} ${Math.round(min / 6) === 10 ? t('time', 'hour') : t('timer', 'hours')}`;

/**
 * Timer trent per uke de siste 3 månedene, regnet fra øktene personen har delt (samme økter som i feeden).
 * Vises bare når du har lov til å se feeden deres. Aldri kroppsvekt eller annet som ikke allerede er delt.
 * Hours trained per week over the last 3 months, from the workouts the person shared (the same ones as in the feed).
 */
export function PersonHours({ userId, name }: { userId: string; name: string }) {
  const [items, setItems] = useState<{ started_at: string; duration_s: number }[] | null>(null);
  useEffect(() => {
    let live = true;
    const since = new Date(startOfWeek(Date.now()) - (WEEKS - 1) * 7 * 86_400_000).toISOString();
    void social()
      ?.activityTimes(userId, since)
      .then((rows) => live && setItems(rows))
      .catch(() => live && setItems([]));
    return () => {
      live = false;
    };
  }, [userId]);
  const weeks = useMemo(() => (items ? weeklyHours(items, WEEKS) : []), [items]);
  if (!items || items.length === 0) return null;
  const now = weeks.at(-1)!;
  const average = weeklyAverage(weeks, (w) => w.minutes / 60, weeks[0].start);
  return (
    <div className="border-t border-line pt-4" data-person-hours>
      <StatCard value={hours(now.minutes)} caption={t('denne uka', 'this week')}>
        <BarTrend
          data={weeks.map((w) => ({ x: w.x, y: Math.round((w.minutes / 60) * 10) / 10 }))}
          label={t(`Timer per uke, ${name}`, `Hours per week, ${name}`)}
          unit={t('t', 'hrs')}
          decimals={1}
          tick={(v) => `${v} ${t('t', v === 1 ? 'hr' : 'hrs')}`}
        />
        <p className="mt-2 text-[13px] leading-snug text-pencil">
          {t(
            'Hver søyle er én uke: timer trent de siste 3 månedene, fra øktene som er delt.',
            'Each bar is one week: hours trained over the last 3 months, from shared workouts.',
          )}{' '}
          {average > 0 && (
            <span className="text-muted">
              {t('Snitt', 'Average')}:{' '}
              <span className="font-num font-semibold text-ink">
                {num(average, 1)} {t('t', 'hrs')}
              </span>{' '}
              {t('per uke', 'per week')}.
            </span>
          )}
        </p>
      </StatCard>
    </div>
  );
}

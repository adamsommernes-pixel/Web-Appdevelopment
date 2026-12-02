import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { EmptyState, Page } from '../../components/ui';
import { Avatar } from '../../components/widgets';
import { useSetting } from '../../lib/settings';
import { durationShort, num, toDisplay } from '../../lib/format';
import { social } from '../../social';
import type { FeedItem } from '../../social/feed';
import { WorkoutSets, timeAgo } from './ActivityCard';
import { t } from '../../i18n';

/** Hvor mange økter bakover vi leter når siden åpnes uten økta fra feeden. How far back to look on a direct open. */
const LOOKBACK = 100;

/**
 * En annens økt: bilde, tall og alle øvelser med sett. Åpnes fra feeden (økta følger med), eller direkte
 * (da hentes den fra personens feed). Someone's workout, opened from the feed or directly.
 */
export function ActivityPage() {
  const { owner = '', id = '' } = useParams();
  const passed = (useLocation().state as { item?: FeedItem } | null)?.item;
  const [item, setItem] = useState<FeedItem | null | undefined>(
    passed && passed.activity.id === id && passed.activity.user_id === owner ? passed : undefined,
  );
  const unit = useSetting('unit');

  useEffect(() => {
    if (item !== undefined) return;
    const b = social();
    if (!b) return setItem(null);
    let live = true;
    void (async () => {
      try {
        const activity = (await b.feed({ userId: owner, limit: LOOKBACK })).find((x) => x.id === id);
        if (!activity) return live && setItem(null);
        const [author] = await b.people([owner]);
        const photos = activity.data.photo ? await b.photoUrls([activity.data.photo]).catch(() => ({}) as Record<string, string>) : {};
        if (live) setItem({ activity, author, reactions: [], photoUrl: activity.data.photo ? photos[activity.data.photo] : undefined });
      } catch {
        if (live) setItem(null);
      }
    })();
    return () => {
      live = false;
    };
  }, [item, owner, id]);

  if (item === undefined)
    return (
      <Page title={t('Økt', 'Workout')} back>
        <p className="mt-10 text-center text-muted">{t('Laster …', 'Loading …')}</p>
      </Page>
    );
  if (item === null)
    return (
      <Page title={t('Økt', 'Workout')} back>
        <EmptyState
          icon="history"
          title={t('Fant ikke økta', 'Workout not found')}
          text={t('Den kan være fjernet, eller du kan ikke se den.', 'It may have been removed, or you cannot see it.')}
        />
      </Page>
    );

  const { activity: a, author, photoUrl } = item;
  const d = a.data;
  const name = author?.display_name ?? t('Ukjent', 'Unknown');
  const stats: [string, string][] = [
    [t('Tid', 'Time'), durationShort(d.duration_s * 1000)],
    ...(d.volume_kg > 0 ? [[t('Volum', 'Volume'), `${num(toDisplay(d.volume_kg, unit), 0)} ${unit}`] as [string, string]] : []),
    [t('Sett', 'Sets'), String(d.sets)],
  ];

  return (
    <Page title={a.name} back>
      <div data-activity-page={a.id}>
        <Link to={author ? `/u/${author.handle}` : '#'} className="flex items-center gap-2.5">
          <Avatar name={name} color={author?.color ?? '#6c6c72'} size={36} />
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold">{name}</span>
            <span className="block truncate text-[13px] text-faint">{timeAgo(a.started_at)}</span>
          </span>
        </Link>
        <dl className="mt-4 flex gap-6">
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[12px] text-faint">{label}</dt>
              <dd className="font-num text-[15px] text-ink">{value}</dd>
            </div>
          ))}
        </dl>
        {photoUrl && <img src={photoUrl} alt="" className="mt-4 aspect-[4/3] w-full rounded-2xl bg-raised object-cover" data-cover />}
        <div className="card mt-4 py-4">
          <WorkoutSets exercises={d.exercises} unit={unit} />
        </div>
      </div>
    </Page>
  );
}

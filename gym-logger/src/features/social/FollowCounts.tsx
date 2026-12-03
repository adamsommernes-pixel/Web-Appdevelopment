import { useEffect, useState } from 'react';
import { plural } from '../../lib/format';
import { social, type FollowCounts as Counts } from '../../social';
import { useGraph } from '../../social/graph';
import { t } from '../../i18n';

/** «12 følgere · 8 følger». Henter på nytt når dine egne følgere endres. Skjules om tallene ikke kan hentes. */
export function FollowCounts({
  userId,
  className = '',
  onClick,
  stacked,
}: {
  userId: string;
  className?: string;
  onClick?: () => void;
  /** Tallet over merkelappen (profilsiden). Number above the label. */
  stacked?: boolean;
}) {
  const { rel } = useGraph();
  const [c, setC] = useState<Counts | null>(null);
  const key = `${rel.followers.length}/${rel.following.length}`;
  useEffect(() => {
    const b = social();
    if (!b) return;
    let live = true;
    b.followCounts(userId)
      .then((r) => live && setC(r))
      .catch(() => live && setC(null));
    return () => {
      live = false;
    };
  }, [userId, key]);
  if (!c) return null;
  // Som på Instagram: tallet først, så en fast merkelapp («1 Følgere · 0 Følger»)
  const body = stacked ? (
    <>
      {(
        [
          [c.followers, t('Følgere', 'Followers')],
          [c.following, t('Følger', 'Following')],
        ] as const
      ).map(([n, label]) => (
        <span key={label} className="flex min-w-16 flex-col items-center">
          <b className="font-num text-lg leading-tight font-semibold text-ink">{n}</b> <span className="text-[13px]">{label}</span>
        </span>
      ))}
    </>
  ) : (
    <>
      <span>
        <b className="font-num text-ink">{c.followers}</b> {t('Følgere', 'Followers')}
      </span>
      <span aria-hidden="true" className="text-faint">
        ·
      </span>
      <span>
        <b className="font-num text-ink">{c.following}</b> {t('Følger', 'Following')}
      </span>
    </>
  );
  const cls = `flex items-center ${stacked ? 'gap-4' : 'gap-2 text-sm'} text-muted ${className}`;
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={`${cls} active:opacity-70`}
      data-follow-counts
      aria-label={t(
        `${plural(c.followers, 'følger', 'følgere')}, følger ${c.following}. Vis folk`,
        `${plural(c.followers, 'follower', 'followers')}, ${c.following} following. Show people`,
      )}
    >
      {body}
    </button>
  ) : (
    <p className={cls} data-follow-counts>
      {body}
    </p>
  );
}

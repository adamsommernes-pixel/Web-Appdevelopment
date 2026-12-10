import { DEFAULT_ACCENT } from '../../lib/theme';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { getProfile } from '../../db/repo';
import { useUser } from '../../auth/AuthProvider';
import { useSupport } from '../../lib/support';
import { SupportBar } from '../support/SupportBar';
import { IconButton, Page, SectionTitle, Stat } from '../../components/ui';
import { db } from '../../db/dexie';
import { usePRMap } from '../../lib/prs';
import { num } from '../../lib/format';
import { Avatar } from '../../components/widgets';
import { Icon, type IconName } from '../../components/Icon';
import { InstallHint } from './InstallHint';
import { TrainingCard } from './TrainingCard';
import { SocialProfileSection } from '../social/SocialProfileSection';
import { locale, t } from '../../i18n';
import { shareApp } from '../../lib/shareApp';

export function ProfilePage() {
  const user = useUser();
  const navigate = useNavigate();
  const profile = useLiveQuery(() => getProfile(user.id), [user.id]);

  const since = new Date(profile?.created_at ?? user.created_at).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });

  return (
    <Page
      title={t('Profil', 'Profile')}
      actions={
        <IconButton
          icon="settings"
          label={t('Innstillinger', 'Settings')}
          className="gear-in text-ink"
          onClick={() => navigate('/settings')}
        />
      }
    >
      {/* Bare navn og en linje om deg. Just your name and one line. */}
      <section className="bubble px-4 py-3.5">
        {/* Initialene i brukerens farge ved siden av navnet. Your initials in your colour next to your name. */}
        <div className="flex items-center gap-3">
          <Avatar name={profile?.name || user.name} color={profile?.color || DEFAULT_ACCENT} size={52} />
          <h2 className="min-w-0 truncate text-2xl font-bold">{profile?.name || user.name}</h2>
        </div>
        {/* Mål og økter i uka står under «Treningen din»; her bare når du ble med. Goal and weekly target are in Your training. */}
        <p className="mt-1 text-sm text-muted">
          {t('Medlem siden', 'Member since')} {since}
        </p>
        <button type="button" className="mt-2 text-sm font-medium text-accent" onClick={() => navigate('/profile/edit')}>
          {t('Rediger profil', 'Edit profile')}
        </button>
      </section>

      <AllTime />

      <Shortcuts />

      <SectionTitle>{t('Treningen din', 'Your training')}</SectionTitle>
      <TrainingCard />

      {/* Sosial profil (bare når kontoen er sosial), støtte og deling. Social profile, support and sharing. */}
      <SocialProfileSection />

      <SupportSection />

      <ShareRow />

      <div className="mt-4 empty:hidden">
        <InstallHint />
      </div>
    </Page>
  );
}

/** Alt du har gjort: økter, timer og rekorder. All time: workouts, hours and records. */
function AllTime() {
  const prMap = usePRMap();
  const totals = useLiveQuery(async () => {
    const done = (await db.workouts.toArray()).filter((w) => !w.deleted && w.ended_at);
    const ms = done.reduce((sum, w) => sum + Math.max(0, new Date(w.ended_at!).getTime() - new Date(w.started_at).getTime()), 0);
    return { workouts: done.length, hours: ms / 3_600_000 };
  }, []);
  if (!totals?.workouts) return null;
  return (
    <div className="mt-3 grid grid-cols-3 gap-2" data-all-time>
      <Stat label={t('Økter', 'Workouts')} value={num(totals.workouts, 0)} />
      <Stat label={t('Timer', 'Hours')} value={num(totals.hours, totals.hours < 10 ? 1 : 0)} />
      <Stat label={t('Rekorder', 'Records')} value={num(prMap.size, 0)} />
    </div>
  );
}

/**
 * Snarveier i et rutenett: statistikk, øvelser, kroppsmål og kalender. Kroppsmål er bare dine og deles aldri.
 * Shortcuts in a grid: statistics, exercises, body measures and calendar. Body measures are only yours.
 */
function Shortcuts() {
  const navigate = useNavigate();
  const tiles: { label: string; icon: IconName; to: string }[] = [
    { label: t('Statistikk', 'Statistics'), icon: 'chart', to: '/progress' },
    { label: t('Øvelser', 'Exercises'), icon: 'dumbbell', to: '/progress?vis=alle' },
    { label: t('Kroppsmål', 'Measures'), icon: 'scale', to: '/bodyweight' },
    { label: t('Kalender', 'Calendar'), icon: 'calendar', to: '/history?vis=kalender' },
  ];
  return (
    <nav className="mt-3 grid grid-cols-2 gap-2" aria-label={t('Snarveier', 'Shortcuts')} data-profile-shortcuts>
      {tiles.map((x) => (
        <button
          key={x.to}
          type="button"
          onClick={() => navigate(x.to)}
          className="press bubble flex min-h-12 items-center gap-2.5 px-3.5 text-left text-[15px] font-semibold"
        >
          <Icon name={x.icon} size={19} className="text-muted" />
          {x.label}
        </button>
      ))}
    </nav>
  );
}

/** Støtt RepGrade: månedens utgifter mot gaver, bare her i Profil. The support bar, only in Profile. */
function SupportSection() {
  const status = useSupport();
  if (!status) return null;
  return (
    <>
      <SectionTitle>{t('Støtt RepGrade', 'Support RepGrade')}</SectionTitle>
      <SupportBar status={status} />
    </>
  );
}

/** Del RepGrade med en venn. Share the app with a friend. */
function ShareRow() {
  return (
    <div className="bubble mt-6">
      <button
        type="button"
        onClick={() => void shareApp()}
        className="press-row flex min-h-14 w-full items-center gap-3 px-3.5 py-2 text-left active:bg-line"
      >
        <Icon name="share" size={20} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{t('Del RepGrade', 'Share RepGrade')}</span>
          <span className="block truncate text-[13px] text-faint">
            {t('Send appen til en venn. Gratis, uten reklame.', 'Send the app to a friend. Free, no ads.')}
          </span>
        </span>
        <Icon name="chevron" size={18} className="shrink-0 text-faint" />
      </button>
    </div>
  );
}

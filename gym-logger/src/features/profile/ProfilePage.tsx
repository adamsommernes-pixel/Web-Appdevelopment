import { DEFAULT_ACCENT } from '../../lib/theme';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { getProfile } from '../../db/repo';
import { GOAL_LABEL } from '../../db/types';
import { useUser } from '../../auth/AuthProvider';
import { useSupport } from '../../lib/support';
import { SupportBar } from '../support/SupportBar';
import { IconButton, Page, SectionTitle } from '../../components/ui';
import { Avatar } from '../../components/widgets';
import { Icon } from '../../components/Icon';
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
        <p className="mt-1 text-sm text-muted">
          {profile ? GOAL_LABEL[profile.goal] : ''} · {profile?.weekly_target ?? 3} {t('økter i uka', 'workouts a week')} ·{' '}
          {t('Medlem siden', 'Member since')} {since}
        </p>
        <button type="button" className="mt-2 text-sm font-medium text-accent" onClick={() => navigate('/profile/edit')}>
          {t('Rediger profil', 'Edit profile')}
        </button>
      </section>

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

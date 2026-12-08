import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useUser } from '../../auth/AuthProvider';
import { useGraph } from '../../social/graph';
import { PeopleTab } from './PeopleTab';
import { FeedList } from './FeedList';
import { LeaderboardTab } from './LeaderboardTab';
import { ChallengesTab } from './ChallengesTab';
import { useInbox } from '../../social/inbox';
import { Icon } from '../../components/Icon';
import { Button, EmptyState, Page } from '../../components/ui';
import { Avatar } from '../../components/widgets';
import { socialAvailable } from '../../social';
import { useMySocial } from '../../social/store';
import { SocialSetup } from './SocialSetup';
import { t } from '../../i18n';

/** Sosialt-fanen. Første gang: lag sosial profil. Feed, følgere, ledertavler og utfordringer kommer i neste steg. */
export function SocialPage() {
  const user = useUser();
  if (!socialAvailable(user)) {
    return (
      <Page title={t('Sosialt', 'Social')}>
        <EmptyState
          icon="cloud"
          title={t('Krever konto på nett', 'Needs an online account')}
          text={t(
            'Sosialt virker bare med en konto som er lagret på nett. Denne kontoen er bare lagret på enheten. Alt annet i appen virker som vanlig.',
            'Social only works with an account that is stored online. This account is only stored on this device. Everything else in the app works as usual.',
          )}
        />
      </Page>
    );
  }
  return <SocialHome />;
}

function SocialHome() {
  const { status, profile, error, refresh } = useMySocial();
  if (status === 'idle' || status === 'loading') {
    return (
      <Page title={t('Sosialt', 'Social')}>
        <p className="py-12 text-center text-muted" role="status">
          {t('Laster …', 'Loading …')}
        </p>
      </Page>
    );
  }
  if (status === 'error' && !profile) {
    return (
      <Page title={t('Sosialt', 'Social')}>
        <EmptyState icon="cloud" title={t('Kunne ikke laste Sosialt', "Couldn't load Social")} text={error ?? undefined}>
          <Button full onClick={() => void refresh()}>
            {t('Prøv igjen', 'Try again')}
          </Button>
        </EmptyState>
      </Page>
    );
  }
  if (!profile) {
    return (
      <Page title={t('Lag sosial profil', 'Create social profile')}>
        <p className="mb-5 text-muted">
          {t(
            'Velg hvordan andre finner deg og hva de får se. Du kan endre alt senere under Profil.',
            'Choose how others find you and what they get to see. You can change everything later under Profile.',
          )}
        </p>
        <SocialSetup onSaved={() => {}} />
      </Page>
    );
  }
  return <SocialTabs />;
}

type Tab = 'feed' | 'people' | 'boards' | 'challenges';
const TAB_KEY = 'repgrade-social-tab';

/** Åpne en bestemt fane neste gang Sosialt vises (f.eks. fra et varsel). */
export function openSocialTab(tab: Tab) {
  try {
    sessionStorage.setItem(TAB_KEY, tab);
  } catch {
    /* ignorer */
  }
}

function SocialTabs() {
  const { profile } = useMySocial();
  const g = useGraph();
  const inbox = useInbox();
  const navigate = useNavigate();
  const location = useLocation();
  const [tab, setTab] = useState<Tab>(() => {
    try {
      const saved = sessionStorage.getItem(TAB_KEY);
      return saved === 'people' || saved === 'boards' || saved === 'challenges' ? saved : 'feed';
    } catch {
      return 'feed';
    }
  });
  const [reload, setReload] = useState(0);
  const choose = (next: Tab) => {
    // Står du langt nede i en lang fane (feeden), rulles fanelinja til toppen før byttet. Ellers kan en kort
    // fane (Topp) gjøre siden kortere enn der du står, og iPhone tegner da bunnmenyen for høyt.
    const bar = document.getElementById('social-tabs');
    if (bar) {
      const top =
        bar.getBoundingClientRect().top + window.scrollY - (document.querySelector('header')?.getBoundingClientRect().height ?? 0) - 8;
      if (window.scrollY > top) window.scrollTo({ top, behavior: 'instant' as ScrollBehavior });
    }
    setTab(next);
    try {
      sessionStorage.setItem(TAB_KEY, next);
    } catch {
      /* ignorer */
    }
  };
  // Kom vi hit fra en invitasjon før profilen fantes? Gå videre dit nå.
  const then = (location.state as { then?: string } | null)?.then;
  useEffect(() => {
    if (then) navigate(then, { replace: true });
  }, [then, navigate]);
  if (!profile) return null;
  const requests = g.rel.requests.length;
  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: 'feed', label: t('Feed', 'Feed') },
    { id: 'people', label: t('Folk', 'People'), badge: requests },
    { id: 'boards', label: t('Topp', 'Top') },
    { id: 'challenges', label: t('Utfordringer', 'Challenges') },
  ];
  const actions = (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => navigate('/inbox')}
        aria-label={inbox.unread ? t(`Varsler, ${inbox.unread} nye`, `Notifications, ${inbox.unread} new`) : t('Varsler', 'Notifications')}
        className="relative grid size-11 place-items-center rounded-full text-ink active:bg-raised"
      >
        <Icon name="bell" />
        {inbox.unread > 0 && (
          <span
            className="absolute top-2 right-2 grid min-w-4.5 place-items-center rounded-full bg-danger px-1 text-[10px] leading-4.5 font-bold text-white"
            aria-hidden="true"
          >
            {inbox.unread > 9 ? '9+' : inbox.unread}
          </span>
        )}
      </button>
      <Link
        to={`/u/${profile.handle}`}
        aria-label={t('Din profil', 'Your profile')}
        className="grid size-11 place-items-center rounded-full active:opacity-70"
      >
        <Avatar name={profile.display_name} color={profile.color} size={32} />
      </Link>
    </div>
  );
  return (
    <Page title={t('Sosialt', 'Social')} actions={actions}>
      <div id="social-tabs" role="tablist" aria-label={t('Sosialt', 'Social')} className="relative mb-4 flex border-b border-line">
        {/* Streken under valgt fane glir over til fanen du trykker på. The underline slides to the tapped tab. */}
        <span
          aria-hidden="true"
          data-tab-underline
          className="pointer-events-none absolute -bottom-px left-0 h-0.5 bg-ink transition-transform duration-300 ease-[cubic-bezier(0.2,0.9,0.3,1)]"
          style={{
            width: `${100 / tabs.length}%`,
            transform: `translateX(${
              Math.max(
                0,
                tabs.findIndex((x) => x.id === tab),
              ) * 100
            }%)`,
          }}
        />
        {tabs.map(({ id, label, badge }) => {
          const on = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              // Trykk på Feed når du allerede er der: hent nytt. Tap Feed again to refresh.
              onClick={() => (on && id === 'feed' ? setReload((n) => n + 1) : choose(id))}
              className={`relative -mb-px flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 px-1 text-[15px] transition-colors ${
                on ? 'font-semibold text-ink' : 'text-muted'
              }`}
            >
              {label}
              {!!badge && (
                <span
                  className="grid min-w-5 place-items-center rounded-full bg-danger px-1.5 text-[11px] leading-5 font-bold text-white"
                  aria-label={t(`${badge} forespørsler`, `${badge} requests`)}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {/* Minst én skjerm høy: siden blir aldri kortere enn der du står når du bytter fane (iPhone-feil med bunnmenyen). */}
      <div className="min-h-dvh">
        {tab === 'people' ? (
          <PeopleTab />
        ) : tab === 'boards' ? (
          <LeaderboardTab />
        ) : tab === 'challenges' ? (
          <ChallengesTab />
        ) : (
          <FeedList onFindPeople={() => choose('people')} reload={reload} />
        )}
      </div>
    </Page>
  );
}

import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Icon, type IconName } from './Icon';
import { getActiveWorkout } from '../db/repo';
import { openStartSheet } from '../features/workout/StartSheet';
import { useNow } from '../features/workout/restTimer';
import { duration, isLongAgo } from '../lib/format';
import { useSocialMode } from '../lib/socialMode';
import { useInbox } from '../social/inbox';
import { t } from '../i18n';
import { preloadPage } from '../lib/preload';

// Sosial konto: Sosialt tar plassen til Historikk, og Historikk ligger under Fremgang.
const left = (social: boolean): { to: string; label: string; icon: IconName }[] => [
  { to: '/', label: t('Hjem', 'Home'), icon: 'home' },
  social
    ? { to: '/social', label: t('Sosialt', 'Social'), icon: 'users' }
    : { to: '/history', label: t('Historikk', 'History'), icon: 'history' },
];
const right = (): { to: string; label: string; icon: IconName }[] => [
  { to: '/progress', label: t('Fremgang', 'Progress'), icon: 'chart' },
  { to: '/profile', label: t('Profil', 'Profile'), icon: 'user' },
];

/** Hver fane har sin egen lille animasjon når den velges. Each tab has its own small animation when chosen. */
function iconAnimation(icon: IconName) {
  if (icon === 'history') return 'nav-icon-history';
  if (icon === 'chart') return 'nav-icon-chart';
  if (icon === 'home') return 'nav-icon-home';
  return 'nav-icon-in';
}

function Tab({ to, label, icon, alsoActive, badge }: { to: string; label: string; icon: IconName; alsoActive?: boolean; badge?: number }) {
  return (
    <li className="flex-1">
      <NavLink
        to={to}
        end={to === '/'}
        // Fremgang har grafer i en egen fil: start lastingen allerede ved berøring. Start loading on touch.
        onPointerDown={to === '/progress' ? () => preloadPage('progress') : undefined}
        className={({ isActive }) =>
          `press flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${isActive || alsoActive ? 'text-accent' : 'text-faint'}`
        }
      >
        {({ isActive }) => (
          <>
            {/* Boble bak ikonet på aktiv fane, som boksene i appen; den vokser fram når fanen velges.
                A pill behind the active tab's icon that grows in when the tab is chosen. */}
            <span className="relative grid h-8 w-14 place-items-center">
              {(isActive || alsoActive) && <span className="nav-pill-in absolute inset-0 rounded-full bg-accent-soft" aria-hidden="true" />}
              <span key={isActive || alsoActive ? 'on' : 'off'} className={`relative ${isActive || alsoActive ? iconAnimation(icon) : ''}`}>
                <Icon name={icon} size={22} />
              </span>
              {!!badge && (
                <span
                  className="absolute -top-0.5 right-2 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] leading-4 font-bold text-on-accent"
                  aria-label={t(`${badge} nye varsler`, `${badge} new notifications`)}
                >
                  {badge > 9 ? '9+' : badge}
                </span>
              )}
            </span>
            {label}
          </>
        )}
      </NavLink>
    </li>
  );
}

export function BottomNav() {
  const navigate = useNavigate();
  const active = useLiveQuery(() => getActiveWorkout(), []);
  const now = useNow(1000, !!active);
  const social = useSocialMode();
  const { unread } = useInbox();
  const { pathname } = useLocation();
  // Historikk hører til Fremgang-fanen på en sosial konto.
  const historyInProgress = social && pathname.startsWith('/history');
  return (
    // Menyen svever over siden: en avrundet, halvgjennomsiktig boks med uskarp bakgrunn, så innholdet ruller bak den.
    // The menu floats over the page: a rounded, see-through box with a blurred backdrop, so content scrolls behind it.
    <nav className="pb-safe pointer-events-none px-3 pt-1.5" aria-label={t('Hovedmeny', 'Main menu')} data-floating-nav>
      <div className="pb-2">
        <ul className="pointer-events-auto mx-auto flex max-w-xl items-stretch rounded-[1.5rem] border border-line/60 bg-dock/75 py-0.5 shadow-[0_8px_28px_rgb(0_0_0/0.28)] backdrop-blur-xl backdrop-saturate-150">
          {left(social).map((t) => (
            <Tab key={t.to} {...t} badge={t.to === '/social' ? unread : undefined} />
          ))}
          {/* Start / pågående økt som en vanlig fane, med et tynt blekkomriss rundt ikonet. Start as a normal tab. */}
          <li className="flex-1">
            <button
              type="button"
              onClick={() => (active ? navigate('/workout') : openStartSheet())}
              aria-label={active ? t('Fortsett økt', 'Continue workout') : t('Start økt', 'Start workout')}
              className="press flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-ink"
            >
              <span className={`grid size-7 place-items-center rounded-lg border-2 ${active ? 'border-mark text-mark' : 'border-ink'}`}>
                <Icon name={active ? 'play' : 'plus'} size={16} strokeWidth={2.6} />
              </span>
              <span className="tabular">
                {active
                  ? isLongAgo(active.started_at, now)
                    ? t('Økt', 'Workout')
                    : duration(now - new Date(active.started_at).getTime())
                  : 'Start'}
              </span>
            </button>
          </li>
          {right().map((t) => (
            <Tab key={t.to} {...t} alsoActive={t.to === '/progress' && historyInProgress} />
          ))}
        </ul>
      </div>
    </nav>
  );
}

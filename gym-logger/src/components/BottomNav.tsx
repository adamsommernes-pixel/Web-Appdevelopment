import { useEffect, useRef, useState } from 'react';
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

function Tab({ to, label, icon, on, badge }: { to: string; label: string; icon: IconName; on: boolean; badge?: number }) {
  return (
    <li className="relative z-10 flex-1">
      <NavLink
        to={to}
        end={to === '/'}
        // Fremgang har grafer i en egen fil: start lastingen allerede ved berøring. Start loading on touch.
        onPointerDown={to === '/progress' ? () => preloadPage('progress') : undefined}
        // Trykk på fanen du allerede er på: rull til toppen (som på iPhone). Tap the current tab: scroll to top.
        onClick={() => on && window.scrollTo({ top: 0, behavior: 'smooth' })}
        className={`press flex min-h-[3.25rem] flex-col items-center justify-center gap-0.5 rounded-full text-[10.5px] font-semibold transition-colors duration-300 ${on ? 'text-accent' : 'text-ink/75'}`}
      >
        <span className="relative">
          <span key={on ? 'on' : 'off'} className={`block ${on ? iconAnimation(icon) : ''}`}>
            <Icon name={icon} size={24} strokeWidth={on ? 2.2 : 1.8} />
          </span>
          {!!badge && (
            <span
              className="absolute -top-1 -right-2.5 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] leading-4 font-bold text-on-accent"
              aria-label={t(`${badge} nye varsler`, `${badge} new notifications`)}
            >
              {badge > 9 ? '9+' : badge}
            </span>
          )}
        </span>
        {label}
      </NavLink>
    </li>
  );
}

/** Hvilken fane siden hører til (−1: ingen). Which tab the page belongs to (−1: none). */
function tabIndex(pathname: string, social: boolean): number {
  if (pathname === '/') return 0;
  if (social && /^\/(social|inbox|u\/|activity\/|challenge\/)/.test(pathname)) return 1;
  if (!social && pathname.startsWith('/history')) return 1;
  if (pathname.startsWith('/progress') || (social && pathname.startsWith('/history'))) return 2;
  if (pathname.startsWith('/profile') || pathname.startsWith('/settings')) return 3;
  return -1;
}

/**
 * Glasslinsen bak valgt fane. Den glir til neste fane og strekker seg litt underveis.
 * The glass lens behind the chosen tab. It slides to the next tab and stretches a little on the way.
 */
function Lens({ index }: { index: number }) {
  const last = useRef(index);
  const [moves, setMoves] = useState(0);
  useEffect(() => {
    if (last.current !== index && last.current >= 0 && index >= 0) setMoves((m) => m + 1);
    if (index >= 0) last.current = index;
  }, [index]);
  const at = index >= 0 ? index : last.current;
  return (
    <span
      aria-hidden="true"
      data-moving={moves > 0 || undefined}
      className={`nav-lens pointer-events-none absolute top-1 bottom-1 left-1 rounded-full transition-opacity ${index < 0 ? 'opacity-0' : ''}`}
      style={{ width: 'calc((100% - 0.5rem) / 4)', transform: `translateX(${Math.max(0, at) * 100}%)` }}
    >
      <span key={moves} className="bg-lens shadow-[inset_0_1px_0.5px_var(--glass-spec),inset_0_0_0_0.5px_var(--glass-rim)]" />
    </span>
  );
}

export function BottomNav() {
  const navigate = useNavigate();
  const active = useLiveQuery(() => getActiveWorkout(), []);
  const now = useNow(1000, !!active);
  const social = useSocialMode();
  const { unread } = useInbox();
  const { pathname } = useLocation();
  const tabs = [...left(social), ...right()];
  const index = tabIndex(pathname, social);
  return (
    // Liquid Glass: fanene i én svevende glasskapsel med en linse som glir, og Start som en egen rund knapp i
    // din farge ved siden av (som søkeknappen i iOS 26). Innholdet ruller bak glasset.
    // Liquid Glass: the tabs in one floating glass capsule with a sliding lens, and Start as its own round button
    // in your colour beside it (like the search button in iOS 26). Content scrolls behind the glass.
    <nav className="pb-safe pointer-events-none px-3 pt-2" aria-label={t('Hovedmeny', 'Main menu')} data-floating-nav>
      <div className="mx-auto flex max-w-xl items-center gap-2.5 pb-2">
        <ul className="glass pointer-events-auto relative flex min-w-0 flex-1 items-stretch rounded-full p-1">
          <Lens index={index} />
          {tabs.map((tab, i) => (
            <Tab key={tab.to} {...tab} on={i === index} badge={tab.to === '/social' ? unread : undefined} />
          ))}
        </ul>
        <button
          type="button"
          onClick={() => (active ? navigate('/workout') : openStartSheet())}
          aria-label={active ? t('Fortsett økt', 'Continue workout') : t('Start økt', 'Start workout')}
          data-start-button
          className={`press pointer-events-auto flex h-[3.75rem] shrink-0 items-center justify-center rounded-full ${
            active ? 'glass gap-1.5 px-4 text-ink' : 'glass-tint w-[3.75rem]'
          }`}
        >
          {active ? (
            <>
              <span className="relative grid size-2.5 place-items-center" aria-hidden="true">
                <span className="absolute size-2.5 animate-ping rounded-full bg-mark/60" />
                <span className="size-2 rounded-full bg-mark" />
              </span>
              <span className="font-num text-[15px] font-semibold tabular-nums">
                {isLongAgo(active.started_at, now) ? t('Økt', 'Workout') : duration(now - new Date(active.started_at).getTime())}
              </span>
            </>
          ) : (
            <Icon name="plus" size={28} strokeWidth={2.4} />
          )}
        </button>
      </div>
    </nav>
  );
}

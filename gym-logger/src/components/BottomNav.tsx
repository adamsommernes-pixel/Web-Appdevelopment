import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import { SPRINGS, Spring, VelocityTracker, clamp, project, rubberband } from '../lib/spring';
import { buzz } from '../lib/haptics';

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

function Tab({
  to,
  label,
  icon,
  on,
  lit,
  badge,
}: {
  to: string;
  label: string;
  icon: IconName;
  on: boolean;
  /** Fingeren er over fanen mens linsen dras. The finger is over this tab while the lens is dragged. */
  lit: boolean;
  badge?: number;
}) {
  return (
    <li className="relative z-10 flex-1">
      <NavLink
        to={to}
        end={to === '/'}
        // Fremgang har grafer i en egen fil: start lastingen allerede ved berøring. Start loading on touch.
        onPointerDown={to === '/progress' ? () => preloadPage('progress') : undefined}
        // Trykk på fanen du allerede er på: rull til toppen (som på iPhone). Tap the current tab: scroll to top.
        onClick={() => on && window.scrollTo({ top: 0, behavior: 'smooth' })}
        draggable={false}
        className={`press flex min-h-[3.25rem] flex-col items-center justify-center gap-0.5 rounded-full text-[10.5px] font-semibold transition-colors duration-200 select-none [-webkit-touch-callout:none] ${lit ? 'text-accent' : 'text-ink/75'}`}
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

export function BottomNav() {
  const navigate = useNavigate();
  const active = useLiveQuery(() => getActiveWorkout(), []);
  const now = useNow(1000, !!active);
  const social = useSocialMode();
  const { unread } = useInbox();
  const { pathname } = useLocation();
  const tabs = [...left(social), ...right()];
  const index = tabIndex(pathname, social);
  const lens = useLens(index, tabs.length, (i) => navigate(tabs[i].to));
  return (
    // Liquid Glass: fanene i én svevende glasskapsel med en linse som glir, og Start som en egen rund knapp i
    // din farge ved siden av (som søkeknappen i iOS 26). Innholdet ruller bak glasset. Linsen kan dras mellom fanene.
    // Liquid Glass: the tabs in one floating glass capsule with a sliding lens, and Start as its own round button
    // in your colour beside it (like the search button in iOS 26). Content scrolls behind the glass. The lens can be
    // dragged between tabs.
    <nav className="pb-safe pointer-events-none px-3 pt-2" aria-label={t('Hovedmeny', 'Main menu')} data-floating-nav>
      <div className="mx-auto flex max-w-xl items-center gap-2.5 pb-2">
        <ul
          ref={lens.bar}
          {...lens.handlers}
          className="glass pointer-events-auto relative flex min-w-0 flex-1 touch-none items-stretch rounded-full p-1"
        >
          <span
            ref={lens.el}
            aria-hidden="true"
            data-nav-lens
            className={`pointer-events-none absolute top-1 bottom-1 left-1 rounded-full bg-lens shadow-[inset_0_1px_0.5px_var(--glass-spec),inset_0_0_0_0.5px_var(--glass-rim)] transition-opacity duration-200 will-change-transform ${index < 0 ? 'opacity-0' : ''}`}
            style={{ width: `calc((100% - 0.5rem) / ${tabs.length})` }}
          />
          {tabs.map((tab, i) => (
            <Tab
              key={tab.to}
              {...tab}
              on={i === index}
              lit={lens.hover === null ? i === index : i === lens.hover}
              badge={tab.to === '/social' ? unread : undefined}
            />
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

/**
 * Glasslinsen bak valgt fane, drevet av en fjær (2.16). Den glir til fanen du trykker på og strekker seg litt etter
 * farten, som en dråpe. Du kan også dra den mellom fanene: den følger fingeren, og slipper du med fart, lander den der
 * farten ville båret den. The glass lens behind the chosen tab, driven by a spring: it slides to the tapped tab and
 * stretches with its speed like a drop. It can also be dragged between tabs; release with speed and it lands where
 * the momentum would carry it.
 */
function useLens(index: number, count: number, go: (i: number) => void) {
  const bar = useRef<HTMLUListElement>(null);
  const el = useRef<HTMLSpanElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const hoverRef = useRef<number | null>(null);
  const slot = () => ((bar.current?.clientWidth ?? 8) - 8) / count;
  const spring = useRef<Spring | null>(null);
  if (!spring.current) {
    spring.current = new Spring(0, (x, v) => {
      // Strekk etter farten (bevegelsesuskarphet i det små). Stretch with speed, a small motion blur.
      const s = Math.min(Math.abs(v) / 2600, 0.22);
      return [[el.current, { transform: `translate3d(${x.toFixed(2)}px,0,0) scale(${(1 + s).toFixed(4)},${(1 - s * 0.45).toFixed(4)})` }]];
    });
  }
  const last = useRef(index);

  // Fanen byttes (trykk eller tilbakeknapp): glid dit fra der linsen er nå. Tab changed: slide from where it is.
  useLayoutEffect(() => {
    const s = spring.current!;
    if (index < 0 || drag.current?.active) return;
    const x = index * slot();
    if (last.current < 0 || !el.current?.style.transform || el.current.style.transform === 'none') s.set(x);
    else if (s.target !== x) s.to(x, { damping: 1, response: 0.38 });
    last.current = index;
  });

  // Ny bredde (rotert telefon): flytt linsen uten bevegelse. New width: move the lens without motion.
  useEffect(() => {
    const ul = bar.current;
    if (!ul || typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(() => {
      if (!drag.current && last.current >= 0) spring.current!.set(last.current * slot());
    });
    ro.observe(ul);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  const drag = useRef<{ id: number; x: number; y: number; left: number; grab: number | null; active: boolean } | null>(null);
  const tracker = useRef(new VelocityTracker());
  const suppressClick = useRef(false);
  const setLit = (i: number | null) => {
    if (hoverRef.current === i) return;
    if (i !== null && hoverRef.current !== null) void buzz(6);
    hoverRef.current = i;
    setHover(i);
  };

  const handlers = {
    onPointerDown: (e: React.PointerEvent<HTMLUListElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const left = e.currentTarget.getBoundingClientRect().left + 4;
      const s = spring.current!;
      const w = slot();
      // Startet på linsen: hold avstanden til der du grep. Started on the lens: keep the grab offset.
      const onLens = index >= 0 && e.clientX - left >= s.value && e.clientX - left <= s.value + w;
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, left, grab: onLens ? e.clientX - left - s.value : null, active: false };
      tracker.current.reset();
    },
    onPointerMove: (e: React.PointerEvent<HTMLUListElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x;
      if (!d.active) {
        if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - d.y)) return;
        d.active = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      const w = slot();
      const max = (count - 1) * w;
      const finger = e.clientX - d.left;
      const s = spring.current!;
      let x = finger - (d.grab ?? w / 2);
      // Forbi endene: gummistrikk. Past the ends: rubber-band.
      if (x < 0) x = rubberband(x, w);
      else if (x > max) x = max + rubberband(x - max, w);
      // Grepet linsen: limt til fingeren. Ellers: den tar igjen fingeren raskt. Grabbed: glued; else catches up fast.
      if (d.grab !== null) s.set(x, tracker.current.velocity());
      else s.to(x, { damping: 1, response: 0.16 });
      tracker.current.add(x);
      setLit(clamp(Math.round(clamp(finger - w / 2, 0, max) / w), 0, count - 1));
    },
    onPointerUp: (e: React.PointerEvent<HTMLUListElement>) => {
      const d = drag.current;
      drag.current = null;
      if (!d?.active || d.id !== e.pointerId) return;
      const w = slot();
      const s = spring.current!;
      const v = tracker.current.velocity();
      // Der farten ville båret linsen (rask oppbremsing, som en bryter). Where the speed would carry it.
      const landing = s.value + project(v, 0.99);
      const to = clamp(Math.round(landing / w), 0, count - 1);
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 0);
      setLit(null);
      s.to(to * w, Math.abs(v) > 300 ? { ...SPRINGS.momentum, velocity: v } : { damping: 1, response: 0.3 });
      last.current = to;
      if (to !== index) go(to);
    },
    onPointerCancel: () => {
      drag.current = null;
      setLit(null);
      if (index >= 0) spring.current!.to(index * slot());
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (suppressClick.current) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
  };

  return { bar, el, hover, handlers };
}

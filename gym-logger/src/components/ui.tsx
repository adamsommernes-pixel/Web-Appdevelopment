import { lockScroll, unlockScroll } from '../lib/scrollLock';
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon, type IconName } from './Icon';
import { Logo } from './Logo';
import { t } from '../i18n';
import { useSheetMotion } from './sheetMotion';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

// Fylt aksent for hovedvalget, nøytral flate for resten, ingen kantlinjer. Filled accent for the main action.
// 2.14: hovedknappen er farget glass (lys kant og glans), og alle knapper er kapsler som på iOS 26.
// 2.14: the main button is tinted glass, and every button is a capsule, as on iOS 26.
const VARIANTS: Record<Variant, string> = {
  primary: 'glass-tint font-semibold active:brightness-110',
  secondary: 'bg-raised text-ink font-medium active:bg-line',
  ghost: 'text-accent font-semibold active:bg-raised',
  danger: 'bg-raised text-danger font-medium active:bg-line',
};

export function Button({
  variant = 'primary',
  icon,
  full,
  size = 'md',
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  icon?: IconName;
  full?: boolean;
  /** «sm»: kompakt pille, f.eks. Lagre/Avslutt i toppen. Compact pill for header actions. */
  size?: 'md' | 'sm';
}) {
  return (
    <button
      type="button"
      className={`press inline-flex items-center justify-center gap-2 disabled:opacity-40 disabled:shadow-none ${
        size === 'sm' ? 'min-h-9 rounded-full px-4 text-[15px]' : 'min-h-12 rounded-full px-5 text-[17px]'
      } ${VARIANTS[variant]} ${full ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {icon && <Icon name={icon} size={20} />}
      {children}
    </button>
  );
}

export function IconButton({
  icon,
  label,
  className = '',
  filled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; filled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-icon-button
      className={`press grid size-11 shrink-0 place-items-center rounded-full text-muted active:bg-raised ${className}`}
      {...rest}
    >
      <Icon name={icon} filled={filled} />
    </button>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

/**
 * Når den store tittelen har rullet bort, tones en liten tittel inn i linja øverst (iOS). Rullingen gjør bare et
 * billig tall-sjekk; stilen endres kun når en grense passeres (et data-attributt), og selve toningen er en CSS-
 * overgang som grafikkbrikken kjører. Once the large title has scrolled away, a small title fades into the top bar
 * (iOS). Scrolling only does a cheap number check; styles change only when a threshold is crossed (a data
 * attribute), and the fade itself is a CSS transition run by the compositor.
 */
function useLargeTitle() {
  const head = useRef<HTMLElement>(null);
  const title = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    // Hvor langt det må rulles før tittelen er under linja, målt én gang (og ved ny størrelse).
    // How far to scroll before the title is under the bar, measured once (and on resize).
    let at = 0;
    let edge: boolean | null = null;
    let collapsed: boolean | null = null;
    const measure = () => {
      const h = head.current;
      const tt = title.current;
      if (!h || !tt) return;
      at = tt.getBoundingClientRect().top + window.scrollY - h.offsetHeight + tt.offsetHeight * 0.6;
    };
    const update = () => {
      raf = 0;
      const h = head.current;
      if (!h) return;
      const y = window.scrollY;
      const e = y > 2;
      const c = y > at;
      if (e !== edge) h.toggleAttribute('data-edge', (edge = e));
      if (c !== collapsed) h.parentElement?.toggleAttribute('data-collapsed', (collapsed = c));
    };
    const onScroll = () => (raf ||= requestAnimationFrame(update));
    const onResize = () => {
      measure();
      onScroll();
    };
    measure();
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, []);
  return { head, title };
}

/**
 * Side med iOS-oppsett: en linje øverst med tilbake og handlinger, og en stor tittel under som ruller bort med
 * innholdet. Page in the iOS layout: a top bar with back and actions, and a large title below it that scrolls away.
 */
export function Page({
  title,
  back,
  actions,
  brand,
  shortTitle,
  children,
}: {
  title: ReactNode;
  back?: boolean;
  actions?: ReactNode;
  /** Liten logo og «RepGrade» over tittelen (økt og øvelsesside, synlig i skjermbilder som deles). */
  brand?: boolean;
  /** Tittelen i linja øverst når `title` ikke er tekst. The top-bar title when `title` is not plain text. */
  shortTitle?: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const { head, title: large } = useLargeTitle();
  return (
    <div className="mx-auto w-full max-w-xl">
      {/* Toppen: innholdet tones bort bak linja, og knappene er runde glassknapper som svever (iOS 26).
          The top: content fades away behind the bar, and buttons are floating round glass buttons (iOS 26). */}
      <header ref={head} className="pt-safe scroll-edge sticky top-0 z-20" data-page-head>
        <div className="grid min-h-[3.25rem] grid-cols-[minmax(max-content,1fr)_minmax(0,max-content)_minmax(max-content,1fr)] items-center gap-2 px-3">
          <div className="flex items-center">
            {back && (
              <button
                type="button"
                aria-label={t('Tilbake', 'Back')}
                title={t('Tilbake', 'Back')}
                onClick={() => navigate(-1)}
                className="glass press grid size-11 shrink-0 place-items-center rounded-full text-ink"
              >
                <Icon name="back" size={22} />
              </button>
            )}
          </div>
          {/* Teksten kommer fra CSS (attr), så den ikke står to ganger for skjermlesere. Text via CSS, not read twice. */}
          <div
            aria-hidden="true"
            data-title={typeof title === 'string' ? title : (shortTitle ?? '')}
            className="page-compact-title type-headline pointer-events-none truncate text-center"
          />
          <div className="flex items-center justify-end gap-1.5" data-page-actions>
            {actions}
          </div>
        </div>
      </header>
      <div ref={large} className="page-large-title px-4 pt-0.5 pb-1">
        {brand && <Logo size={11} className="mb-0.5 text-[10px] leading-none text-faint" />}
        <h1 className="type-large-title">{title}</h1>
      </div>
      <main className="px-3.5 pt-2 pb-[calc(var(--dock-h,9rem)+1.5rem)]">{children}</main>
    </div>
  );
}

export function EmptyState({ icon, title, text, children }: { icon: IconName; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {/* Strektegning av en tom stang, med ikonet midt på. Line drawing of an empty bar, icon in the middle. */}
      <div className="relative mb-4 text-pencil" aria-hidden="true">
        <svg width="168" height="56" viewBox="0 0 168 56" fill="none" stroke="currentColor" strokeWidth="1.5">
          <line x1="4" y1="28" x2="164" y2="28" />
          <rect x="18" y="10" width="10" height="36" rx="2" />
          <rect x="30" y="16" width="7" height="24" rx="2" />
          <rect x="131" y="16" width="7" height="24" rx="2" />
          <rect x="140" y="10" width="10" height="36" rx="2" />
        </svg>
        <span className="absolute top-1/2 left-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-raised text-muted">
          <Icon name={icon} size={22} strokeWidth={1.6} />
        </span>
      </div>
      <h2 className="type-title3">{title}</h2>
      {text && <p className="type-callout mt-1 max-w-xs text-muted">{text}</p>}
      {children && <div className="mt-6 w-full max-w-xs">{children}</div>}
    </div>
  );
}

/**
 * Ark som glir opp fra bunnen. Det følger fingeren: dra ned fra toppen (eller fra innholdet når det er rullet helt
 * opp) for å lukke, et raskt kast holder. A sheet that slides up from the bottom and follows the finger: drag down
 * from its top (or from the content once scrolled to the top) to dismiss; a quick flick is enough.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  tall,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  tall?: boolean;
}) {
  // Escape lukker arket. onClose i en ref, så effekten ikke kjøres på nytt ved hver tegning.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKey);
    lockScroll();
    return () => {
      window.removeEventListener('keydown', onKey);
      unlockScroll();
    };
  }, [open]);
  const panel = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLButtonElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const { shown, handleProps, onClickCapture } = useSheetMotion({ open, onClose, panel, scrim, scroller });
  // Mens arket glir ned, vises siste innhold (uten rolle og klikk, så det ikke er i veien).
  const last = useRef<ReactNode>(null);
  if (open) last.current = children;
  if (!open && !shown) return null;
  const closing = !open;
  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center ${closing ? 'pointer-events-none' : ''}`}
      role={closing ? undefined : 'dialog'}
      aria-modal={closing ? undefined : true}
      aria-hidden={closing || undefined}
      aria-label={closing ? undefined : title}
    >
      {/* Dimmet bakgrunn: arket krever svar (modal), så resten tones ned. Opasiteten følger arket. */}
      <button
        ref={scrim}
        type="button"
        aria-label={t('Lukk', 'Close')}
        tabIndex={closing ? -1 : undefined}
        className="absolute inset-0 bg-black/45"
        style={{ opacity: 0 }}
        onClick={onClose}
      />
      {/* Arket er et svevende glassark med runde hjørner hele veien rundt, litt inn fra kantene (iOS 26).
          The sheet floats as a glass pane, rounded all round and inset from the edges (iOS 26). */}
      <div
        ref={panel}
        onClickCapture={onClickCapture}
        data-sheet
        className={`on-glass glass-strong relative mx-2 mb-[max(0.5rem,env(safe-area-inset-bottom))] flex w-[calc(100%-1rem)] max-w-xl flex-col rounded-[2rem] will-change-transform ${
          tall ? 'h-[86vh]' : 'max-h-[86vh]'
        }`}
      >
        <div {...handleProps} className="cursor-grab select-none active:cursor-grabbing" data-sheet-handle>
          <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-faint/40" aria-hidden="true" />
          <div className="flex items-center gap-2 px-5 pt-2 pb-2">
            <h2 className="type-title3 flex-1 font-bold">{title}</h2>
            <button
              type="button"
              aria-label={t('Lukk', 'Close')}
              title={t('Lukk', 'Close')}
              onClick={onClose}
              className="press grid size-9 shrink-0 place-items-center rounded-full bg-fill text-muted"
            >
              <Icon name="x" size={18} strokeWidth={2.4} />
            </button>
          </div>
        </div>
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5">
          {closing ? last.current : children}
        </div>
      </div>
    </div>
  );
}

export interface Action {
  label: string;
  icon?: IconName;
  danger?: boolean;
  /** Vis som flis øverst (verktøy man bruker ofte). Kort tekst i `short`. Shown as a tile at the top. */
  tile?: boolean;
  /** Hovedvalget blant flisene, i aksentfargen. The main tile, in the accent colour. */
  primary?: boolean;
  short?: string;
  onClick: () => void;
}

/**
 * Liste med valg i et ark (brukes som meny). Med `grouped` (øvelsesmenyen i økta): fliser for verktøy øverst,
 * en samlet boks med valg, og farlige valg i en egen boks. With `grouped`: tool tiles, one box, destructive apart.
 */
export function ActionList({ actions, grouped }: { actions: Action[]; grouped?: boolean }) {
  if (!grouped) {
    return (
      <div className="flex flex-col gap-2">
        {actions.map((a) => (
          <Button
            key={a.label}
            variant={a.danger ? 'danger' : 'secondary'}
            icon={a.icon}
            full
            onClick={a.onClick}
            className="justify-start"
          >
            {a.label}
          </Button>
        ))}
      </div>
    );
  }
  const tiles = actions.filter((a) => a.tile && !a.danger);
  const normal = actions.filter((a) => !a.tile && !a.danger);
  const danger = actions.filter((a) => a.danger);
  const row = (a: Action) => (
    <button
      key={a.label}
      type="button"
      onClick={a.onClick}
      className={`flex min-h-12 w-full items-center gap-3 px-3.5 text-left text-[15px] active:bg-line ${a.danger ? 'text-danger' : 'text-ink'}`}
    >
      {a.icon && <Icon name={a.icon} size={18} className={a.danger ? '' : 'text-muted'} />}
      <span className="min-w-0 flex-1 truncate">{a.label}</span>
    </button>
  );
  const group = (list: Action[]) => <div className="divide-y divide-line overflow-hidden rounded-2xl bg-raised">{list.map(row)}</div>;
  return (
    <div className="flex flex-col gap-3">
      {tiles.length > 0 && (
        <div className={`grid gap-2 ${tiles.length >= 4 ? 'grid-cols-4' : tiles.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {tiles.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={a.onClick}
              aria-label={a.label}
              className={`press flex min-h-[4.5rem] flex-col items-center justify-center gap-1.5 rounded-[1.25rem] px-1 text-[13px] font-semibold ${
                a.primary ? 'glass-tint' : 'bg-raised text-ink active:bg-line'
              }`}
            >
              {a.icon && <Icon name={a.icon} size={22} className={a.primary ? '' : 'text-muted'} />}
              <span className="max-w-full truncate">{a.short ?? a.label}</span>
            </button>
          ))}
        </div>
      )}
      {normal.length > 0 && group(normal)}
      {danger.length > 0 && group(danger)}
    </div>
  );
}

/** Holder knappen inne → gjentar handlingen raskere og raskere. */
function useRepeat(fn: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const start = () => {
    stop();
    fnRef.current();
    let delay = 380;
    const loop = () => {
      fnRef.current();
      delay = Math.max(50, delay * 0.8);
      timer.current = setTimeout(loop, delay);
    };
    timer.current = setTimeout(loop, delay);
  };
  useEffect(() => stop, []);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      start();
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fnRef.current();
      }
    },
  };
}

/** Tall med − og + på hver side. Hold inne for å endre raskt. */
export function NumberStepper({
  value,
  onChange,
  step = 1,
  min = 0,
  max = 999,
  label,
  format = (v: number) => String(v),
  size = 'md',
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  label: string;
  format?: (v: number) => string;
  size?: 'md' | 'lg';
}) {
  const valueRef = useRef(value);
  valueRef.current = value;
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 1000) / 1000));
  const change = (d: number) => {
    const next = clamp(valueRef.current + d);
    valueRef.current = next;
    onChange(next);
  };
  const minus = useRepeat(() => change(-step));
  const plus = useRepeat(() => change(step));
  const btn = `grid place-items-center text-accent active:bg-line select-none touch-none ${size === 'lg' ? 'size-14 text-2xl' : 'size-11 text-xl'}`;
  return (
    <div className="flex items-center rounded-full bg-raised" role="group" aria-label={label}>
      <button type="button" aria-label={`${label} minus`} className={`${btn} rounded-l-full`} {...minus}>
        −
      </button>
      <span className={`font-num min-w-12 flex-1 text-center font-bold ${size === 'lg' ? 'text-3xl' : 'text-lg'}`} aria-live="polite">
        {format(value)}
      </span>
      <button type="button" aria-label={`${label} ${t('pluss', 'plus')}`} className={`${btn} rounded-r-full`} {...plus}>
        +
      </button>
    </div>
  );
}

export function Chip({ active, children, onClick }: { active?: boolean; children: ReactNode; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`press min-h-9 shrink-0 rounded-full px-3.5 text-[15px] font-medium ${
        active ? 'bg-accent text-on-accent' : 'bg-raised text-ink'
      }`}
    >
      {children}
    </button>
  );
}

/**
 * Rekordmerke. `fresh`: rekorden kom nettopp, så merket animeres inn (spretter inn, pokalen vipper, teksten lyser opp).
 * `delay` (ms) forskyver det, så flere merker kommer etter hverandre.
 * PR badge. `fresh`: the record just happened, so the badge animates in. `delay` (ms) staggers several badges.
 */
export function PRBadge({ label, fresh = false, delay = 0 }: { label?: string; fresh?: boolean; delay?: number }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-mark-soft px-2 py-0.5 text-[13px] font-semibold text-mark-strong${
        fresh ? ' pr-fresh' : ''
      }`}
      style={fresh && delay ? ({ '--pr-delay': `${delay}ms` } as CSSProperties) : undefined}
    >
      <Icon name="trophy" size={13} />
      {label ?? 'PR'}
    </span>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  // Seksjonsoverskrift: tydelig, i vanlig skrift (ikke små grå versaler). Section heading: clear, sentence case.
  return <h2 className="type-title3 mt-6 mb-2.5 px-1 font-bold text-ink">{children}</h2>;
}

/** Liten nøkkeltall-boks. */
export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card py-2 text-center">
      <div className="font-num text-lg font-bold">{value}</div>
      <div className="text-[13px] text-muted">{label}</div>
    </div>
  );
}

// Fylte felt uten kantlinje (som iOS); aksentring ved fokus. Filled fields, accent ring on focus.
export const inputClass =
  'min-h-12 w-full rounded-2xl bg-raised px-4 text-[17px] outline-none placeholder:text-faint focus:ring-2 focus:ring-accent/60';

/** Siste plass per glider (`memory`), så den kan gli videre når siden byttes. Last index per thumb, across pages. */
const thumbMemory = new Map<string, number>();

/**
 * Den grå markeringen i en fanerad som glir over til fanen du trykker på. Legges først i en `relative`
 * beholder med like brede kolonner og `p-1`; knappene får `relative z-10` og ingen egen bakgrunn.
 * `memory` husker plassen mellom sider (f.eks. Fremgang ↔ Historikk), så den glir fra forrige fane.
 * The highlight in a segmented control that slides to the tapped tab.
 */
export function SegmentThumb({
  index,
  count,
  gap = 0,
  memory,
  className = 'bg-segment shadow-[0_2px_8px_rgb(0_0_0/0.18),inset_0_1px_0_rgb(255_255_255/0.18)]',
}: {
  index: number;
  count: number;
  /** Avstand mellom kolonnene i rem (som gap-1 = 0.25). Column gap in rem. */
  gap?: number;
  memory?: string;
  className?: string;
}) {
  const remembered = memory ? thumbMemory.get(memory) : undefined;
  const [shown, setShown] = useState(remembered ?? index);
  useEffect(() => {
    if (memory) thumbMemory.set(memory, index);
    if (shown === index) return;
    // Én ramme med forrige plass først, så glir den. Paint the previous spot once, then slide.
    const id = requestAnimationFrame(() => setShown(index));
    return () => cancelAnimationFrame(id);
  }, [index, memory, shown]);
  if (index < 0) return null;
  return (
    <span
      aria-hidden="true"
      data-segment-thumb
      className={`pointer-events-none absolute top-1 bottom-1 left-1 rounded-full transition-transform duration-[380ms] ease-(--spring) ${className}`}
      style={{
        width: `calc((100% - 0.5rem - ${(count - 1) * gap}rem) / ${count})`,
        transform: `translateX(calc(${shown} * (100% + ${gap}rem)))`,
      }}
    />
  );
}

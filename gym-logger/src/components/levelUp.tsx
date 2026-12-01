import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from './Icon';
import { TierEmblem, tierAccent } from './TierBadge';
import type { LevelEvent } from '../lib/strength';
import { buzz } from '../lib/haptics';
import { num } from '../lib/format';
import { getSetting } from '../lib/settings';
import { t } from '../i18n';

// Nytt beste løft: et kort glir ned med fremgangen, og ved nytt totalnivå kommer en
// fullskjerm «Nivå opp». Samme enkle store-mønster som toast.tsx.

export type ShownLevelEvent = LevelEvent & { id: number; exerciseLabel: string; unit: 'kg' | 'lbs'; bw: number };

let current: ShownLevelEvent | null = null;
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function showLevelEvent(ev: LevelEvent, exerciseLabel: string, bw: number) {
  void getSetting('unit').then((unit) => {
    current = { ...ev, id: ++seq, exerciseLabel, unit, bw };
    emit();
    const up = isLevelUp(current);
    void buzz(up ? [60, 40, 60, 40, 200] : [25, 40, 25]);
  });
}

export const isLevelUp = (ev: LevelEvent) => ev.overallAfter.tier.index > ev.overallBefore.tier.index;

function close(id: number) {
  if (current?.id === id) {
    current = null;
    emit();
  }
}

/** Teller jevnt fra `from` til `to`. */
function useTween(from: number, to: number, ms: number, delay = 0) {
  const [v, setV] = useState(from);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setV(to);
      return;
    }
    let raf = 0;
    const start = performance.now() + delay;
    const step = (now: number) => {
      const p = Math.max(0, Math.min(1, (now - start) / ms));
      const eased = 1 - Math.pow(1 - p, 3);
      setV(from + (to - from) * eased);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [from, to, ms, delay]);
  return v;
}

export function LevelHost() {
  const ev = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
  if (!ev) return null;
  return isLevelUp(ev) ? <LevelUpOverlay key={ev.id} ev={ev} /> : <RecordCard key={ev.id} ev={ev} />;
}

/** Ny rekord uten nytt totalnivå: kort øverst som lukker seg selv. Trykk åpner øvelsen. */
function RecordCard({ ev }: { ev: ShownLevelEvent }) {
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  const before = ev.before;
  const liftUp = !before || ev.after.tier.index > before.tier.index;
  const fromScore = before && !liftUp ? before.score : ev.after.tier.min;
  const score = useTween(fromScore, ev.after.score, 1100, 300);
  const tier = ev.after.tier;
  const accent = tierAccent(tier.index);

  useEffect(() => {
    const leave = setTimeout(() => setLeaving(true), 3800);
    const gone = setTimeout(() => close(ev.id), 4100);
    return () => {
      clearTimeout(leave);
      clearTimeout(gone);
    };
  }, [ev.id]);

  // Bare det viktigste: øvelsen, nivået og poengene. Just the lift, its level and its points.
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex justify-center px-3 pt-safe">
      <div
        role="status"
        aria-live="polite"
        className={`level-card pointer-events-auto relative mt-3 w-full max-w-md overflow-hidden rounded-xl border border-line bg-surface shadow-2xl ${leaving ? 'leaving' : ''}`}
      >
        <button
          type="button"
          onClick={() => {
            close(ev.id);
            navigate(`/exercise/${ev.exerciseId}`);
          }}
          aria-label={t(`${ev.exerciseLabel}: se rekorder og nivå`, `${ev.exerciseLabel}: see records and level`)}
          className="flex w-full items-center gap-3 p-3 pr-10 text-left"
        >
          <span className="level-emblem-in shrink-0">
            <TierEmblem index={tier.index} size={44} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm text-muted">{ev.exerciseLabel}</span>
            <span className="block text-lg font-bold" style={{ color: accent }}>
              {tier.name}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="font-num block text-2xl font-bold">{num(score, 1)}</span>
            <span className="block text-xs text-muted">{t('poeng', 'points')}</span>
          </span>
        </button>
        <button
          type="button"
          aria-label={t('Lukk', 'Close')}
          onClick={() => close(ev.id)}
          className="absolute top-1 right-1 grid size-9 place-items-center text-faint"
        >
          <Icon name="x" size={16} />
        </button>
      </div>
    </div>
  );
}

/** Nytt totalnivå: fullskjerm med emblem. «Se styrkenivå» åpner nivåsiden. */
function LevelUpOverlay({ ev }: { ev: ShownLevelEvent }) {
  const navigate = useNavigate();
  const tier = ev.overallAfter.tier;
  const score = useTween(ev.overallBefore.score, ev.overallAfter.score, 900, 300);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    btn.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-up-title"
      className="fixed inset-0 z-[80] flex animate-fade flex-col items-center justify-center overflow-hidden bg-bg/95 px-6 text-center"
    >
      <div className="level-emblem-in relative">
        <TierEmblem index={tier.index} size={128} />
      </div>
      <p className="level-text-in mt-6 text-sm font-semibold text-muted" style={{ animationDelay: '250ms' }}>
        {t('Nytt nivå', 'New level')}
      </p>
      <h2 id="level-up-title" className="level-text-in mt-1 text-4xl font-bold text-ink" style={{ animationDelay: '350ms' }}>
        {tier.name}
      </h2>
      <p className="level-text-in mt-3 text-muted" style={{ animationDelay: '450ms' }}>
        <span className="font-num">{num(score, 1)}</span> {t('poeng', 'points')}
      </p>
      <button
        ref={btn}
        type="button"
        onClick={() => close(ev.id)}
        className="level-text-in mt-10 min-h-12 w-full max-w-xs rounded-xl bg-accent font-semibold text-on-accent"
        style={{ animationDelay: '600ms' }}
      >
        {t('Fortsett', 'Continue')}
      </button>
      <button
        type="button"
        onClick={() => {
          close(ev.id);
          navigate('/level');
        }}
        className="level-text-in mt-2 min-h-12 w-full max-w-xs rounded-xl font-semibold text-muted"
        style={{ animationDelay: '650ms' }}
      >
        {t('Se styrkenivå', 'See strength level')}
      </button>
    </div>
  );
}

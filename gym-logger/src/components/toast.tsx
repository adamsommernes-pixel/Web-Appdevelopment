import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Spring, VelocityTracker, project, rubberband } from '../lib/spring';
import { Icon } from './Icon';
import { t } from '../i18n';

// Kort melding nederst på skjermen, med valgfri «Angre»-knapp.
// Samme enkle store-mønster som confirm.tsx.

interface Toast {
  id: number;
  message: string;
  action?: { label: string; onClick: () => void | Promise<void> };
  ms: number;
}

let current: Toast | null = null;
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function showToast(message: string, action?: Toast['action'], ms = 5000) {
  current = { id: ++seq, message, action, ms };
  emit();
}

/** Melding med «Angre» etter en sletting. */
export function undoToast(message: string, undo: () => void | Promise<void>) {
  showToast(message, { label: t('Angre', 'Undo'), onClick: undo });
}

function dismiss(id: number) {
  if (current?.id === id) {
    current = null;
    emit();
  }
}

export function ToastHost() {
  const toast = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => dismiss(toast.id), toast.ms);
    return () => clearTimeout(t);
  }, [toast]);
  const swipe = useSwipeAway(() => toast && dismiss(toast.id));
  if (!toast) return null;
  return (
    <div className="mx-auto w-full max-w-xl px-3 pb-2" role="status" aria-live="polite">
      <div
        key={toast.id}
        ref={swipe.ref}
        {...swipe.handlers}
        className="glass on-glass flex animate-rise touch-none items-center gap-3 rounded-full py-1.5 pr-1.5 pl-5"
      >
        <span className="flex-1 text-sm">{toast.message}</span>
        {toast.action && (
          <button
            type="button"
            className="min-h-10 rounded-full px-3 font-semibold text-accent active:bg-line"
            onClick={async () => {
              dismiss(toast.id);
              await toast.action!.onClick();
            }}
          >
            {toast.action.label}
          </button>
        )}
        <button
          type="button"
          aria-label={t('Lukk melding', 'Dismiss message')}
          className="grid size-10 place-items-center rounded-full text-faint active:bg-line"
          onClick={() => dismiss(toast.id)}
        >
          <Icon name="x" size={18} />
        </button>
      </div>
    </div>
  );
}

/**
 * Dra meldingen ned for å lukke den (følger fingeren, et kast holder). Drag the message down to dismiss it.
 */
function useSwipeAway(onAway: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const away = useRef(onAway);
  away.current = onAway;
  const spring = useRef<Spring | null>(null);
  if (!spring.current) {
    spring.current = new Spring(0, (y) => {
      const el = ref.current;
      if (!el) return;
      el.style.transform = y ? `translate3d(0,${y}px,0)` : '';
      el.style.opacity = String(Math.max(0, 1 - Math.max(0, y) / 90));
    });
  }
  const drag = useRef<{ id: number; y: number; active: boolean } | null>(null);
  const tracker = useRef(new VelocityTracker());
  const handlers = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      spring.current!.stop();
      drag.current = { id: e.pointerId, y: e.clientY - spring.current!.value, active: false };
      tracker.current.reset();
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      const raw = e.clientY - d.y;
      if (!d.active) {
        if (Math.abs(raw) < 8) return;
        d.active = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      const y = raw < 0 ? rubberband(raw, 60) : raw;
      spring.current!.set(y);
      tracker.current.add(y);
    },
    onPointerUp: () => {
      const d = drag.current;
      drag.current = null;
      if (!d?.active) return;
      const s = spring.current!;
      const v = tracker.current.velocity();
      if (s.value + project(v) > 50) s.to(120, { velocity: v, response: 0.25, onRest: () => (s.set(0), away.current()) });
      else s.to(0, { velocity: v, response: 0.3 });
    },
    onPointerCancel: () => {
      drag.current = null;
      spring.current!.to(0);
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (spring.current!.value !== 0) e.stopPropagation();
    },
  };
  return { ref, handlers };
}

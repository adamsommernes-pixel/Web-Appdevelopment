import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { SPRINGS, Spring, VelocityTracker, clamp, prefersReducedMotion, project, rubberband } from '../lib/spring';

/**
 * Ark som følger fingeren (2.16). Arket kommer opp og går ned med en fjær, kan dras ned 1:1 fra toppen (eller fra
 * innholdet når det er rullet helt opp), og et raskt kast lukker det selv om du bare dro litt. Drar du oppover,
 * gir det etter som en gummistrikk. Arket kan gripes midt i bevegelsen. Med «reduser bevegelse» tones det inn og ut.
 *
 * Sheets that follow the finger (2.16). A sheet presents and dismisses on a spring, can be dragged down 1:1 from
 * its top (or from its content once scrolled to the top), and a quick flick dismisses even after a short drag.
 * Dragging up rubber-bands. It can be grabbed mid-flight. With reduced motion it cross-fades instead.
 */
export function useSheetMotion({
  open,
  onClose,
  panel,
  scrim,
  scroller,
}: {
  open: boolean;
  onClose: () => void;
  panel: RefObject<HTMLElement | null>;
  scrim: RefObject<HTMLElement | null>;
  scroller?: RefObject<HTMLElement | null>;
}) {
  const [shown, setShown] = useState(open);
  const openRef = useRef(open);
  openRef.current = open;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const height = useRef(0);
  // Fjæra flytter arket og demper bakgrunnen i samme ramme. The spring moves the sheet and dims the scrim together.
  const spring = useRef<Spring | null>(null);
  if (!spring.current) {
    spring.current = new Spring(0, (y) => {
      const p = panel.current;
      if (p) p.style.transform = y ? `translate3d(0,${y}px,0)` : '';
      const s = scrim.current;
      if (s) s.style.opacity = String(clamp(1 - y / (height.current || 1), 0, 1));
    });
  }
  // Høyden måles når den trengs (innholdet kan ha endret seg). Height is measured when needed.
  const measure = useCallback(() => (height.current = panel.current?.offsetHeight || 0), [panel]);

  if (open && !shown) setShown(true);

  // Inn: start under kanten og fjær opp. Present: start below the edge and spring up.
  useLayoutEffect(() => {
    if (!open || !panel.current) return;
    const s = spring.current!;
    if (prefersReducedMotion()) {
      s.set(0);
      fade(panel.current, scrim.current, true);
      return;
    }
    if (!s.running && s.value === 0) s.set(measure() + 16);
    s.to(0, { damping: 1, response: 0.4 });
  }, [open, panel, scrim, measure]);

  // Ut: fortsett fra der arket er, med fingerens fart hvis det ble kastet. Dismiss from where it is, with the
  // finger's velocity if it was flicked; unmount when it has gone.
  useEffect(() => {
    if (open || !shown) return;
    const s = spring.current!;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      s.stop();
      s.set(0);
      setShown(false);
    };
    if (prefersReducedMotion()) {
      fade(panel.current, scrim.current, false);
      const id = setTimeout(finish, 180);
      return () => clearTimeout(id);
    }
    s.to(measure() + 16, { damping: 1, response: 0.3, onRest: finish });
    // Sikkerhetsnett hvis bildene står (bakgrunnsfane). Safety net when frames are paused (background tab).
    const id = setTimeout(finish, 900);
    return () => clearTimeout(id);
  }, [open, shown, panel, scrim, measure]);

  // Dra ned for å lukke. Drag down to dismiss.
  const drag = useRef<{ id: number; x: number; y: number; from: number; active: boolean } | null>(null);
  const tracker = useRef(new VelocityTracker());
  const dragged = useRef(false);

  const begin = useCallback(
    (id: number, x: number, y: number) => {
      const s = spring.current!;
      // Gripes midt i bevegelsen: stopp der arket er og følg fingeren med en gang. Caught mid-flight: follow at once.
      const caught = s.running;
      s.stop();
      measure();
      drag.current = { id, x, y, from: s.value, active: caught };
      tracker.current.reset();
      tracker.current.add(s.value);
      return caught;
    },
    [measure],
  );

  /** Returnerer true når draget tilhører arket. Returns true while the drag belongs to the sheet. */
  const move = useCallback(
    (id: number, x: number, y: number, fromContent: boolean) => {
      const d = drag.current;
      if (!d || d.id !== id) return false;
      const dx = x - d.x;
      const dy = y - d.y;
      if (!d.active) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) return (void (drag.current = null), false);
        // Fra innholdet: bare nedover, og bare når det er rullet helt opp. From content: only down, at the very top.
        if (fromContent && (dy < 10 || (scroller?.current?.scrollTop ?? 0) > 0)) {
          if (dy < -10) drag.current = null;
          return false;
        }
        if (Math.abs(dy) < 10) return false;
        d.active = true;
        // Ingen hopp når terskelen passeres. No jump when the threshold is crossed.
        d.y = y - Math.sign(dy) * 0.0001;
        (document.activeElement as HTMLElement | null)?.blur?.();
      }
      const raw = d.from + (y - d.y);
      const next = raw < 0 ? rubberband(raw, height.current || 600) : raw;
      spring.current!.set(next);
      tracker.current.add(next);
      return true;
    },
    [scroller],
  );

  const end = useCallback((id: number, cancelled = false) => {
    const d = drag.current;
    if (!d || d.id !== id) return;
    drag.current = null;
    const s = spring.current!;
    if (!d.active) {
      // Grepet midt i bevegelsen og sluppet uten å dra: fullfør dit den skulle. Grabbed and let go: finish.
      if (s.value !== 0 && openRef.current) s.to(0);
      return;
    }
    dragged.current = true;
    setTimeout(() => (dragged.current = false), 0);
    const v = cancelled ? 0 : tracker.current.velocity();
    const h = height.current || 1;
    const landing = s.value + project(v);
    if (!cancelled && landing > h * 0.45 && v > -200) {
      s.velocity = v;
      closeRef.current();
      // Lukket ikke eieren arket (f.eks. ulagrede endringer), spretter det tilbake. If the owner kept it open, settle back.
      setTimeout(() => openRef.current && !s.running && s.to(0, { ...SPRINGS.momentum, velocity: v }), 60);
      return;
    }
    s.to(0, Math.abs(v) > 300 ? { ...SPRINGS.momentum, velocity: v } : { damping: 1, response: 0.3, velocity: v });
  }, []);

  // Berøring i innholdet: egne lyttere, så vi kan stoppe nettleserens egen rulling når arket dras.
  // Touches in the content: own listeners, so the browser's scroll can be stopped while the sheet is dragged.
  useEffect(() => {
    const el = scroller?.current;
    if (!shown || !el) return;
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || blocksDrag(e.target as Element, el)) return;
      const tch = e.touches[0];
      begin(tch.identifier, tch.clientX, tch.clientY);
    };
    const onMove = (e: TouchEvent) => {
      const tch = e.changedTouches[0];
      if (tch && move(tch.identifier, tch.clientX, tch.clientY, true) && e.cancelable) e.preventDefault();
    };
    const onEnd = (e: TouchEvent) => {
      const tch = e.changedTouches[0];
      if (tch) end(tch.identifier, e.type === 'touchcancel');
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  }, [shown, scroller, begin, move, end]);

  /** Spres på toppen av arket (håndtak og tittel): dras med mus, penn og finger. Spread on the sheet's top. */
  const handleProps = {
    style: { touchAction: 'none' } as const,
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const caught = begin(e.pointerId, e.clientX, e.clientY);
      // Fang pekeren med en gang (så draget følger med utenfor toppen), men ikke på Lukk-knappen, som skal få klikket.
      // Capture at once so the drag keeps tracking outside the top, except on the close button, which needs its click.
      if (caught || !(e.target as Element).closest('button')) e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const was = drag.current?.active;
      if (move(e.pointerId, e.clientX, e.clientY, false) && !was && !e.currentTarget.hasPointerCapture(e.pointerId))
        e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => end(e.pointerId),
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => end(e.pointerId, true),
  };

  /** Et klikk rett etter et drag skal ikke trykke på knappen under fingeren. No click right after a drag. */
  const onClickCapture = (e: React.MouseEvent) => {
    if (dragged.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  return { shown, handleProps, onClickCapture };
}

/** Rører fingeren noe som selv bruker draget (sorteringshåndtak, 3D, glidere)? Does the touch belong to a control? */
function blocksDrag(target: Element | null, root: Element): boolean {
  for (let el = target; el && el !== root; el = el.parentElement) {
    if (el instanceof HTMLInputElement && el.type === 'range') return true;
    if (el.hasAttribute('data-no-sheet-drag')) return true;
    if (getComputedStyle(el).touchAction === 'none') return true;
  }
  return false;
}

function fade(panel: HTMLElement | null, scrim: HTMLElement | null, inward: boolean) {
  const frames = inward ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }];
  const opts: KeyframeAnimationOptions = { duration: inward ? 200 : 180, easing: 'ease', fill: 'both' };
  panel?.animate?.(frames, opts);
  scrim?.animate?.(frames, opts);
}

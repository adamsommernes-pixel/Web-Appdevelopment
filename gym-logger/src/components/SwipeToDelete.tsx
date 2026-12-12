import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { buzz } from '../lib/haptics';
import { Spring, VelocityTracker, project, rubberband } from '../lib/spring';
import { t } from '../i18n';

/** Hvor langt (andel av bredden) raden må ende før den slettes. How far (share of width) the row must land to delete. */
const THRESHOLD = 0.4;

/**
 * Dra raden til venstre for å slette. Raden følger fingeren 1:1; et raskt kast sletter selv etter et kort drag, fordi
 * vi regner ut hvor farten ville båret raden. Et kort, rolig drag fjærer tilbake med fingerens fart. Mot høyre gir
 * den etter som en gummistrikk. Vertikal rulling påvirkes ikke: draget tas først når bevegelsen er tydelig sidelengs.
 * Swipe left to delete. The row tracks the finger 1:1; a quick flick deletes even after a short drag, because we
 * project where the velocity would carry it. A short, slow drag springs back with the finger's velocity. Dragging
 * right rubber-bands. Vertical scrolling is untouched: the drag only starts once the motion is clearly sideways.
 */
export function SwipeToDelete({ children, onDelete }: { children: ReactNode; onDelete: () => void }) {
  const row = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const [armed, setArmed] = useState(false);
  const armedRef = useRef(false);
  const gone = useRef(false);
  const start = useRef<{ x: number; y: number; id: number; from: number; active: boolean } | null>(null);
  const width = useRef(1);
  const tracker = useRef(new VelocityTracker());
  const spring = useRef<Spring | null>(null);
  if (!spring.current) {
    spring.current = new Spring(0, (x) => {
      if (row.current) row.current.style.transform = x ? `translate3d(${x}px,0,0)` : '';
      if (back.current) back.current.style.opacity = x < -0.5 ? '1' : '0';
    });
  }
  useEffect(() => () => spring.current?.stop(), []);

  const arm = (on: boolean) => {
    if (armedRef.current === on) return;
    armedRef.current = on;
    setArmed(on);
    // Kjennes i det raden passerer grensen, ikke etterpå. Felt exactly as the row crosses the line.
    if (on) void buzz(10);
  };

  const release = (cancelled: boolean) => {
    const s = start.current;
    start.current = null;
    if (!s?.active) return;
    const sp = spring.current!;
    const v = cancelled ? 0 : tracker.current.velocity();
    const landing = sp.value + project(v);
    if (!cancelled && landing < -width.current * THRESHOLD && v < 200) {
      gone.current = true;
      arm(true);
      void buzz(15);
      // Fortsetter ut med fingerens fart. Carries on out with the finger's velocity.
      sp.to(-width.current, { damping: 1, response: 0.25, velocity: Math.min(v, 0), onRest: onDelete });
    } else {
      arm(false);
      sp.to(0, { damping: 1, response: 0.3, velocity: v });
    }
  };

  return (
    <div className="relative overflow-hidden" data-swipe-row>
      <div
        ref={back}
        className={`absolute inset-0 flex items-center justify-end gap-2 pr-4 text-sm font-semibold transition-colors ${armed ? 'bg-danger text-white' : 'bg-danger/25 text-danger'}`}
        aria-hidden="true"
        style={{ opacity: 0 }}
      >
        <Icon name="trash" size={18} className={`transition-transform duration-300 ease-(--spring-snappy) ${armed ? 'scale-110' : ''}`} />
        {t('Slett', 'Delete')}
      </div>
      <div
        ref={row}
        className="relative bg-surface"
        style={{ touchAction: 'pan-y' }}
        onPointerDown={(e) => {
          if (gone.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
          width.current = e.currentTarget.offsetWidth || 1;
          const sp = spring.current!;
          // Grepet mens den fjærer tilbake: fortsett derfra. Grabbed while springing back: continue from there.
          const caught = sp.running;
          sp.stop();
          start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, from: sp.value, active: caught };
          tracker.current.reset();
          if (caught) e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s || s.id !== e.pointerId) return;
          const mx = e.clientX - s.x;
          const my = e.clientY - s.y;
          if (!s.active) {
            if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx)) return void (start.current = null);
            if (mx > -10 || Math.abs(mx) < Math.abs(my) * 1.5) return;
            s.active = true;
            // Ingen hopp ved terskelen. No jump at the threshold.
            s.x = e.clientX;
            e.currentTarget.setPointerCapture(e.pointerId);
            (document.activeElement as HTMLElement | null)?.blur?.();
          }
          const raw = s.from + (e.clientX - s.x);
          const x = raw > 0 ? rubberband(raw, width.current) : raw;
          spring.current!.set(x);
          tracker.current.add(x);
          arm(x < -width.current * THRESHOLD);
        }}
        onPointerUp={() => release(false)}
        onPointerCancel={() => release(true)}
      >
        {children}
      </div>
    </div>
  );
}

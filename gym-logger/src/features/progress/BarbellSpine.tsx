import { useEffect, useMemo, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { db } from '../../db/dexie';
import { nextRoutine } from '../../db/repo';
import { usePRMap } from '../../lib/prs';
import { useSetting } from '../../lib/settings';
import { dateShort, num, toDisplay } from '../../lib/format';
import { t } from '../../i18n';
import { spineData } from './spine';

/**
 * «Barbell Spine»: de siste øktene som skiver på en stang (størrelse = volum, ring = rekord), og neste
 * planlagte økt som en stiplet skive til høyre. Trykk på en skive åpner økta. Rulles til nyeste ved åpning.
 * The last sessions as plates on a bar; the next planned workout dashed on the right.
 */
export function BarbellSpine() {
  const navigate = useNavigate();
  const unit = useSetting('unit');
  const prMap = usePRMap();
  const scroller = useRef<HTMLDivElement>(null);
  const data = useLiveQuery(async () => {
    const [workouts, sets, next] = await Promise.all([db.workouts.toArray(), db.sets.toArray(), nextRoutine()]);
    return { workouts, sets, next };
  }, []);
  const plates = useMemo(() => {
    if (!data) return [];
    const setWorkout = new Map(data.sets.map((s) => [s.id, s.workout_id]));
    const prWorkouts = new Set([...prMap.keys()].map((id) => setWorkout.get(id)).filter((x): x is string => !!x));
    return spineData(data.workouts, data.sets, prWorkouts);
  }, [data, prMap]);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [plates.length]);

  if (!data || plates.length === 0) return null;
  const big = 64;
  return (
    <section aria-label={t('Øktene dine som skiver på en stang', 'Your workouts as plates on a bar')} className="mb-4" data-spine>
      <div className="mb-1 flex items-baseline justify-between text-sm">
        <span className="text-[15px] font-semibold text-muted">{t('Stanga', 'The bar')}</span>
      </div>
      <div ref={scroller} className="relative -mx-3.5 overflow-x-auto px-3.5 pb-1" style={{ scrollbarWidth: 'none' }}>
        <ul className="relative flex items-center gap-1.5" style={{ height: big + 26 }}>
          {/* Stanga: en tynn strek gjennom midten av skivene */}
          <span aria-hidden="true" className="absolute inset-x-0 h-0.5 bg-line" style={{ top: big / 2 - 1 }} />
          {plates.map((p, i) => {
            const d = Math.round(big * p.size);
            const newest = i === plates.length - 1;
            return (
              // Skivene glir inn på stanga én etter én (nyeste sist). Plates slide onto the bar one by one.
              <li
                key={p.id}
                className="relative flex shrink-0 animate-plate flex-col items-center"
                style={{ width: Math.max(d, 30), animationDelay: `${Math.min(i, 20) * 35}ms` }}
              >
                <button
                  type="button"
                  onClick={() => navigate(`/history/${p.id}`)}
                  aria-label={`${p.name}, ${dateShort(p.date)}, ${num(toDisplay(p.volume, unit), 0)} ${unit}${p.pr ? `, ${t('rekord', 'record')}` : ''}`}
                  className="grid place-items-center"
                  style={{ height: big }}
                >
                  <span
                    className={`grid place-items-center rounded-full border-2 bg-raised ${p.pr ? 'border-mark' : 'border-line'} ${newest ? 'outline-2 outline-offset-2 outline-ink/50' : ''}`}
                    style={{ width: d, height: d }}
                  >
                    {/* Hullet i skiva / the plate's centre hole */}
                    <span className="block rounded-full bg-bg" style={{ width: d * 0.24, height: d * 0.24 }} />
                  </span>
                </button>
                <span className="font-num mt-0.5 text-[11px] whitespace-nowrap text-pencil">{dateShort(p.date)}</span>
              </li>
            );
          })}
          {data.next && (
            <li className="relative flex shrink-0 flex-col items-center pl-2" style={{ width: 48 }}>
              <span className="grid place-items-center" style={{ height: big }}>
                <span
                  className="block rounded-full border-2 border-dashed border-pencil bg-bg"
                  style={{ width: 36, height: 36 }}
                  aria-label={`${t('Neste', 'Next')}: ${data.next.name}`}
                  role="img"
                />
              </span>
              <span className="mt-0.5 text-[11px] whitespace-nowrap text-pencil">{t('Neste', 'Next')}</span>
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/dexie';
import { usePRMap } from '../../lib/prs';
import { useSetting } from '../../lib/settings';
import { durationShort, num, plural, toDisplay } from '../../lib/format';
import { isoWeek } from '../../lib/range';
import { locale, t } from '../../i18n';
import { weekSpine, type WeekPlate } from './spine';

const weekDate = (ms: number) => new Date(ms).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }).replace('.', '');

/** «Uke 50: 2 t 30 min · 3 økter · 12 400 kg · 1 rekord». One line about a week. */
function weekText(p: WeekPlate, unit: 'kg' | 'lbs') {
  const parts = [
    p.workouts ? durationShort(p.minutes * 60_000) : t('Ingen økter', 'No workouts'),
    ...(p.workouts ? [plural(p.workouts, t('økt', 'workout'), t('økter', 'workouts'))] : []),
    ...(p.volume > 0 ? [`${num(toDisplay(p.volume, unit), 0)} ${unit}`] : []),
    ...(p.pr ? [t('rekord', 'record')] : []),
  ];
  return parts.join(' · ');
}

/**
 * «Stanga»: ukene dine som vektskiver på en stang, én skive per uke (mandag–søndag). Størrelse = timer
 * trent den uka, ring = minst én rekord. Trykk på en skive for tallene den uka. Rulles til denne uka ved åpning.
 * Your weeks as plates on a bar: size = hours trained, ring = a record. Tap a plate for that week's numbers.
 */
export function BarbellSpine() {
  const unit = useSetting('unit');
  const prMap = usePRMap();
  const scroller = useRef<HTMLDivElement>(null);
  const data = useLiveQuery(async () => {
    const [workouts, sets] = await Promise.all([db.workouts.toArray(), db.sets.toArray()]);
    return { workouts, sets };
  }, []);
  const plates = useMemo(() => {
    if (!data) return [];
    const setWorkout = new Map(data.sets.map((s) => [s.id, s.workout_id]));
    const prWorkouts = new Set([...prMap.keys()].map((id) => setWorkout.get(id)).filter((x): x is string => !!x));
    return weekSpine(data.workouts, data.sets, prWorkouts);
  }, [data, prMap]);
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [plates.length]);

  if (!data || plates.length === 0) return null;
  const big = 64;
  const chosen = plates.find((p) => p.start === picked) ?? plates.at(-1)!;
  return (
    <section aria-labelledby="spine-title" className="mb-5" data-spine>
      <h2 id="spine-title" className="text-[15px] font-semibold text-muted">
        {t('Stanga · uke for uke', 'The bar · week by week')}
      </h2>
      <p className="mt-0.5 mb-1 text-[13px] leading-snug text-pencil" data-spine-help>
        {t(
          'Hver skive er én uke. Jo større skive, jo flere timer trente du. Ring rundt betyr at du satte rekord den uka.',
          'Each plate is one week. The bigger the plate, the more hours you trained. A ring means you set a record that week.',
        )}
      </p>
      <div ref={scroller} className="relative -mx-3.5 overflow-x-auto px-3.5 pb-1" style={{ scrollbarWidth: 'none' }}>
        <ul className="relative flex items-center gap-1.5" style={{ height: big + 26 }}>
          {/* Stanga: en tynn strek gjennom midten av skivene */}
          <span aria-hidden="true" className="absolute inset-x-0 h-0.5 bg-line" style={{ top: big / 2 - 1 }} />
          {plates.map((p, i) => {
            const d = p.workouts ? Math.round(big * p.size) : 14;
            const on = p.start === chosen.start;
            const label = p.current ? t('Denne uka', 'This week') : `${t('Uke', 'Week')} ${isoWeek(p.start)}`;
            return (
              // Skivene glir inn på stanga én etter én (nyeste sist). Plates slide onto the bar one by one.
              <li
                key={p.start}
                className="relative flex shrink-0 animate-plate flex-col items-center"
                style={{ width: Math.max(d, 34), animationDelay: `${Math.min(i, 20) * 35}ms` }}
              >
                <button
                  type="button"
                  onClick={() => setPicked(p.start)}
                  aria-pressed={on}
                  aria-label={`${label}, ${weekText(p, unit)}`}
                  className="grid place-items-center"
                  style={{ height: big, width: Math.max(d, 34) }}
                >
                  {p.workouts ? (
                    <span
                      className={`grid place-items-center rounded-full border-2 bg-raised ${p.pr ? 'border-mark' : 'border-line'} ${on ? 'outline-2 outline-offset-2 outline-ink/60' : ''}`}
                      style={{ width: d, height: d }}
                    >
                      {/* Hullet i skiva / the plate's centre hole */}
                      <span className="block rounded-full bg-bg" style={{ width: d * 0.24, height: d * 0.24 }} />
                    </span>
                  ) : (
                    // Uke uten økter: en liten stiplet ring. A week without workouts: a small dashed ring.
                    <span
                      className={`block rounded-full border-2 border-dashed border-line bg-bg ${on ? 'outline-2 outline-offset-2 outline-ink/60' : ''}`}
                      style={{ width: d, height: d }}
                    />
                  )}
                </button>
                <span className={`font-num mt-0.5 text-[10px] whitespace-nowrap ${on ? 'text-ink' : 'text-pencil'}`}>
                  {weekDate(p.start)}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="mt-1 text-sm" role="status" data-spine-week>
        <span className="font-semibold">
          {chosen.current ? t('Denne uka', 'This week') : `${t('Uke', 'Week')} ${isoWeek(chosen.start)}`}
        </span>
        <span className="text-muted"> · {weekText(chosen, unit)}</span>
      </p>
    </section>
  );
}

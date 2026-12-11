import { useLiveQuery } from 'dexie-react-hooks';
import { useLocation, useNavigate } from 'react-router-dom';
import { db } from '../db/dexie';
import { getActiveWorkout, nextPendingSet, setsForWorkout, workoutExercises } from '../db/repo';
import { useNow } from '../features/workout/restTimer';
import { duration, isLongAgo } from '../lib/format';
import { formatSet } from '../lib/kinds';
import { exerciseName } from '../lib/exerciseName';
import { useSetting } from '../lib/settings';
import { Icon } from './Icon';
import { t } from '../i18n';

/**
 * Økta som pågår, som en «spiller» over bunnmenyen: navn, tid og neste sett. Ett trykk tar deg tilbake.
 * Vises på alle sider utenom Hjem og selve økta, og ikke mens hvilenedtellingen står der (den viser det samme).
 * The live workout as a mini-player above the bottom menu.
 */
export function SessionBar() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const rest = useSetting('restTimer');
  const unit = useSetting('unit');
  const info = useLiveQuery(async () => {
    const w = await getActiveWorkout();
    if (!w) return null;
    const s = nextPendingSet(await workoutExercises(w.id), await setsForWorkout(w.id));
    const ex = s ? await db.exercises.get(s.exercise_id) : undefined;
    const empty = s && s.reps === 0 && s.weight === 0 && !s.distance_km;
    const next = s ? (empty ? exerciseName(ex) : `${exerciseName(ex)} ${formatSet(s, ex?.kind ?? 'weight', unit)}`) : null;
    return { workout: w, next };
  }, [unit]);
  // Hjem har sitt eget «Økt pågår»-kort. Home already shows its own live-workout card.
  const visible = !!info && pathname !== '/' && pathname !== '/workout' && !pathname.startsWith('/summary') && !rest;
  const now = useNow(1000, visible);
  if (!visible || !info) return null;
  const { workout, next } = info;
  const time = isLongAgo(workout.started_at, now) ? null : duration(now - new Date(workout.started_at).getTime());
  return (
    // Glasskapsel over menyen (som «spilles nå» i iOS 26). A glass capsule above the menu, like iOS 26's mini player.
    <div className="pointer-events-none px-3 pt-2" data-dock="session">
      <button
        type="button"
        onClick={() => navigate('/workout')}
        aria-label={`${t('Til økta', 'Back to workout')}: ${workout.name}`}
        className="glass press pointer-events-auto mx-auto flex w-full max-w-xl items-center gap-3 rounded-full py-2.5 pr-4 pl-5 text-left"
        data-session-bar
      >
        <span className="relative grid size-2.5 shrink-0 place-items-center" aria-hidden="true">
          <span className="absolute size-2.5 animate-ping rounded-full bg-mark/60" />
          <span className="size-2 rounded-full bg-mark" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="truncate font-semibold">{workout.name}</span>
            {time && <span className="font-num shrink-0 text-sm text-muted">{time}</span>}
          </span>
          <span className="block truncate text-sm text-pencil">
            {next ? `${t('Neste', 'Next')}: ${next}` : t('Alle sett er gjort', 'All sets done')}
          </span>
        </span>
        <Icon name="play" size={20} className="shrink-0 text-accent" />
      </button>
    </div>
  );
}

import { useLiveQuery } from 'dexie-react-hooks';
import { useLocation } from 'react-router-dom';
import { db } from '../../db/dexie';
import { getActiveWorkout, nextPendingSet, setsForWorkout, toggleSetDone, workoutExercises } from '../../db/repo';
import { useUser } from '../../auth/AuthProvider';
import { celebrateSet } from '../../lib/strengthLive';
import { showLevelEvent } from '../../components/levelUp';
import { showToast } from '../../components/toast';
import { formatSet } from '../../lib/kinds';
import { exerciseName } from '../../lib/exerciseName';
import { useSetting } from '../../lib/settings';
import { buzz } from '../../lib/haptics';
import { Icon } from '../../components/Icon';
import { startRest } from './restTimer';
import { t } from '../../i18n';

/**
 * Tommelsonen i økta: neste sett med vekt og reps, og én stor knapp som fullfører det og starter pausen.
 * Vises bare på økta, når neste sett har tall og ingen pause går (da viser nedtellingen det samme).
 * The thumb zone: the next set and one big button that completes it and starts the rest timer.
 */
export function NextSetBar() {
  const user = useUser();
  const { pathname } = useLocation();
  const rest = useSetting('restTimer');
  const unit = useSetting('unit');
  const next = useLiveQuery(async () => {
    const w = await getActiveWorkout();
    if (!w) return null;
    const wes = await workoutExercises(w.id);
    const sets = await setsForWorkout(w.id);
    const s = nextPendingSet(wes, sets);
    if (!s) return null;
    const we = wes.find((x) => x.id === s.workout_exercise_id);
    const ex = await db.exercises.get(s.exercise_id);
    const kind = ex?.kind ?? 'weight';
    const ofExercise = sets
      .filter((x) => x.workout_exercise_id === s.workout_exercise_id && !x.deleted)
      .sort((a, b) => a.position - b.position);
    // Sett uten reps (tomme, eller tidsøvelser med stoppeklokke) fylles inn i raden; da vises ikke knappen.
    const empty = s.reps === 0 && !s.distance_km;
    if (empty) return null;
    return {
      set: s,
      rest: we?.rest_seconds ?? 0,
      name: exerciseName(ex),
      index: ofExercise.findIndex((x) => x.id === s.id) + 1,
      total: ofExercise.length,
      values: formatSet(s, kind, unit),
    };
  }, [unit]);
  if (pathname !== '/workout' || rest || !next) return null;

  const complete = async () => {
    if (!(await toggleSetDone(next.set.id))) return;
    void buzz(20);
    void startRest(next.rest);
    void celebrateSet(user.id, next.set.id, showLevelEvent, (m) => showToast(m, undefined, 7000));
  };

  return (
    // Glasskapsel over menyen. A glass capsule above the menu.
    <div className="pointer-events-none px-3 pt-2" data-dock="next" data-next-set>
      <div className="glass pointer-events-auto mx-auto flex w-full max-w-xl items-center gap-3 rounded-[1.75rem] py-1.5 pr-1.5 pl-5">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm text-pencil">
            {next.name} · {t('sett', 'set')} {next.index}/{next.total}
          </div>
          <div className="font-num truncate text-xl font-bold">{next.values}</div>
        </div>
        <button
          type="button"
          onClick={() => void complete()}
          aria-label={`${t('Ferdig sett', 'Done set')}: ${next.name} ${t('sett', 'set')} ${next.index}`}
          className="glass-tint press flex min-h-14 shrink-0 items-center gap-2 rounded-full px-5 text-lg font-bold"
        >
          <Icon name="check" size={22} strokeWidth={2.6} />
          {t('Ferdig', 'Done')}
        </button>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/dexie';
import {
  deleteRoutine,
  duplicateRoutine,
  folderNames,
  getActiveWorkout,
  restore,
  routineItems,
  saveRoutine,
  sortedRoutines,
  startWorkout,
} from '../../db/repo';
import { ActionList, Page } from '../../components/ui';
import { showInfo } from '../../components/confirm';
import { showToast, undoToast } from '../../components/toast';
import { useExerciseMap } from '../workout/ExercisePicker';
import { exerciseName } from '../../lib/exerciseName';
import { dateShort, duration, num, plural, toDisplay } from '../../lib/format';
import { MoveSheet, NameSheet } from './RoutineList';
import { t } from '../../i18n';
import { StatCard } from '../../components/StatCard';
import { LineTrend } from '../../components/charts';
import { useSetting } from '../../lib/settings';
import { kindOf, formatSet } from '../../lib/kinds';
import { SET_TYPE_SHORT, type WorkoutSet } from '../../db/types';
import { SET_TYPE_COLOR } from '../../lib/setTypes';
import { lastRunSets, routineRuns } from './history';

type Metric = 'volume' | 'reps' | 'duration';

/**
 * Siden for en rutine som finnes: fliser for Start, Endre øvelser, Gi nytt navn og Mappe, øvelsene i en boks,
 * og Dupliser og Slett for seg. Skjemaet (RoutineEditor) brukes til å lage rutiner og til å endre øvelsene.
 * The page for an existing routine: tiles, the exercises in a box, duplicate and delete apart.
 */
export function RoutinePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const exMap = useExerciseMap();
  const data = useLiveQuery(async () => {
    const routine = await db.routines.get(id);
    if (!routine || routine.deleted) return null;
    // Alle gangene rutinen er gjort, med settene, til grafen og «sist» per øvelse. Every run, for the chart and "last time".
    const workouts = await db.workouts.where('routine_id').equals(id).toArray();
    const sets = await db.sets
      .where('workout_id')
      .anyOf(workouts.map((w) => w.id))
      .toArray();
    return { routine, items: await routineItems(id), folders: folderNames(await sortedRoutines()), workouts, sets };
  }, [id]);
  const [renaming, setRenaming] = useState(false);
  const [moving, setMoving] = useState(false);
  const [metric, setMetric] = useState<Metric>('volume');
  const [pick, setPick] = useState<{ metric: Metric; i: number } | null>(null);
  const unit = useSetting('unit');
  const runs = useMemo(() => (data ? routineRuns(id, data.workouts, data.sets) : []), [data, id]);
  const lastSets = useMemo(() => (data ? lastRunSets(runs, data.sets) : new Map<string, WorkoutSet[]>()), [data, runs]);

  if (data === undefined)
    return (
      <Page title={t('Rutine', 'Routine')} back>
        {null}
      </Page>
    );
  if (data === null)
    return (
      <Page title={t('Rutine', 'Routine')} back>
        <p className="py-6 text-center text-muted">{t('Fant ikke rutinen.', 'Routine not found.')}</p>
      </Page>
    );
  const { routine, items, folders } = data;

  const start = async () => {
    if (await getActiveWorkout()) {
      await showInfo(
        t(
          'Du har allerede en økt i gang. Avslutt den før du starter en ny.',
          'You already have a workout in progress. Finish it before starting a new one.',
        ),
      );
      navigate('/workout');
      return;
    }
    await startWorkout({ routineId: id });
    navigate('/workout');
  };
  const picked = pick?.metric === metric && pick.i < runs.length ? pick.i : null;
  const shownRun = picked !== null ? runs[picked] : runs.at(-1);
  const valueOf = (r: (typeof runs)[number]) =>
    metric === 'volume' ? Math.round(toDisplay(r.volume, unit)) : metric === 'reps' ? r.reps : Math.round(r.minutes);
  const fmtValue = (v: number) =>
    metric === 'volume' ? `${num(v, 0)} ${unit}` : metric === 'reps' ? `${num(v, 0)} reps` : duration(v * 60_000);
  const draft = items.map(({ id: itemId, exercise_id, target_sets, target_reps, rest_seconds, notes }) => ({
    id: itemId,
    exercise_id,
    target_sets,
    target_reps,
    rest_seconds,
    notes: notes ?? '',
  }));

  return (
    <Page title={routine.name} back>
      <p className="mb-4 text-sm text-muted" data-routine-meta>
        {routine.folder ? `${routine.folder} · ` : ''}
        {t(plural(items.length, 'øvelse', 'øvelser'), plural(items.length, 'exercise', 'exercises'))}
      </p>

      <ActionList
        grouped
        actions={[
          {
            label: t('Start økt', 'Start workout'),
            short: t('Start', 'Start'),
            tile: true,
            primary: true,
            icon: 'play',
            onClick: () => void start(),
          },
          {
            label: t('Endre øvelser', 'Edit exercises'),
            short: t('Øvelser', 'Exercises'),
            tile: true,
            icon: 'edit',
            onClick: () => navigate(`/routines/${id}/edit`),
          },
          { label: t('Gi nytt navn', 'Rename'), short: t('Navn', 'Name'), tile: true, icon: 'note', onClick: () => setRenaming(true) },
          {
            label: t('Flytt til mappe', 'Move to folder'),
            short: t('Mappe', 'Folder'),
            tile: true,
            icon: 'list',
            onClick: () => setMoving(true),
          },
        ]}
      />

      {/* Hver gang rutinen er gjort: trykk på et punkt for å se den økta i overskriften. Every run; tap a point. */}
      {runs.length >= 2 && shownRun && (
        <div className="mt-6" data-routine-history>
          <StatCard
            value={fmtValue(valueOf(shownRun))}
            caption={dateShort(shownRun.date)}
            pills={[
              { key: 'volume', label: t('Volum', 'Volume') },
              { key: 'reps', label: 'Reps' },
              { key: 'duration', label: t('Tid', 'Duration') },
            ]}
            active={metric}
            onPick={setMetric}
          >
            <LineTrend
              data={runs.map((r) => ({ x: dateShort(r.date), y: valueOf(r) }))}
              label={`${metric === 'volume' ? t('Volum', 'Volume') : metric === 'reps' ? 'Reps' : t('Tid', 'Duration')} ${t('per økt', 'per workout')}`}
              unit={metric === 'volume' ? unit : metric === 'reps' ? 'reps' : t('min', 'min')}
              selected={picked}
              onSelect={(i) => setPick(i === null ? null : { metric, i })}
            />
          </StatCard>
        </div>
      )}

      {/* Øvelsene i en boks, med sett, reps, hvile og notatet fra rutinen. The exercises in a box. */}
      <h2 className="mt-6 mb-2 text-[15px] font-semibold text-muted">{t('Øvelser', 'Exercises')}</h2>
      {items.length ? (
        <ul className="bubble divide-y divide-line" aria-label={t('Øvelser i rutinen', 'Exercises in the routine')}>
          {items.map((it) => (
            <li key={it.id} className="px-3.5 py-3">
              <div className="flex items-baseline gap-3">
                <span className="min-w-0 flex-1 truncate font-medium">{exerciseName(exMap.get(it.exercise_id))}</span>
                <span className="font-num shrink-0 text-sm text-pencil">
                  {it.target_sets} × {it.target_reps}
                </span>
              </div>
              <div className="text-[13px] text-pencil">
                {t('hvile', 'rest')} {duration(it.rest_seconds * 1000)}
                {it.notes?.trim() ? ` · ${it.notes.trim()}` : ''}
              </div>
              <LastSets sets={lastSets.get(it.exercise_id)} unit={unit} />
            </li>
          ))}
        </ul>
      ) : (
        <button
          type="button"
          onClick={() => navigate(`/routines/${id}/edit`)}
          className="bubble w-full px-3.5 py-4 text-left text-sm text-muted"
        >
          {t('Ingen øvelser ennå. Trykk for å legge til.', 'No exercises yet. Tap to add some.')}
        </button>
      )}

      <div className="mt-6">
        <ActionList
          grouped
          actions={[
            {
              label: t('Dupliser rutine', 'Duplicate routine'),
              icon: 'repeat',
              onClick: async () => {
                const copy = await duplicateRoutine(id);
                navigate(`/routines/${copy}`, { replace: true });
                showToast(t('Kopi laget.', 'Copy created.'));
              },
            },
            {
              label: t('Slett rutine', 'Delete routine'),
              icon: 'trash',
              danger: true,
              onClick: async () => {
                const removed = await deleteRoutine(id);
                navigate(-1);
                undoToast(t(`«${routine.name}» er slettet`, `“${routine.name}” deleted`), () => restore(removed));
              },
            },
          ]}
        />
      </div>

      <NameSheet
        open={renaming}
        title={t('Gi nytt navn', 'Rename')}
        label={t('Navn på rutinen', 'Routine name')}
        max={60}
        initial={routine.name}
        onClose={() => setRenaming(false)}
        onSave={async (name) => {
          await saveRoutine({ id, name: name.trim(), notes: routine.notes }, draft);
          setRenaming(false);
        }}
      />
      <MoveSheet routine={moving ? routine : null} folders={folders} onClose={() => setMoving(false)} />
    </Page>
  );
}

/**
 * Settene fra sist rutinen ble gjort, som en liten tabell. Oppvarming, drop-sett og til feil får bokstav og farge.
 * The sets from the last run as a small table. Warm-up, drop and failure sets get a letter and colour.
 */
function LastSets({ sets, unit }: { sets: WorkoutSet[] | undefined; unit: 'kg' | 'lbs' }) {
  if (!sets?.length) return null;
  const kind = kindOf(sets[0].exercise_id);
  const weight = kind === 'weight';
  let n = 0;
  return (
    <table className="mt-2 w-full text-sm" data-last-sets>
      <caption className="sr-only">{t('Sist gang', 'Last time')}</caption>
      <thead>
        <tr className="text-left text-[11px] font-semibold tracking-wide text-faint uppercase">
          <th className="w-14 py-1 font-semibold">{t('Sett', 'Set')}</th>
          {weight ? (
            <>
              <th className="py-1 font-semibold">{unit}</th>
              <th className="py-1 font-semibold">Reps</th>
            </>
          ) : (
            <th className="py-1 font-semibold">{t('Sist', 'Last')}</th>
          )}
        </tr>
      </thead>
      <tbody>
        {sets.map((s) => {
          const short = SET_TYPE_SHORT[s.set_type];
          if (!short) n++;
          return (
            <tr key={s.id} className="font-num odd:bg-raised/60">
              <td
                className="rounded-l-lg py-1 pl-2 font-bold"
                style={{ color: s.set_type === 'normal' ? 'var(--color-muted)' : SET_TYPE_COLOR[s.set_type] }}
              >
                {short || n}
              </td>
              {weight ? (
                <>
                  <td className="py-1">{num(toDisplay(s.weight, unit))}</td>
                  <td className="rounded-r-lg py-1">{s.reps}</td>
                </>
              ) : (
                <td className="rounded-r-lg py-1">{formatSet(s, kind, unit)}</td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

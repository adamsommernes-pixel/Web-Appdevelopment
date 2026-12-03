import { useState } from 'react';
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
import { duration, plural } from '../../lib/format';
import { MoveSheet, NameSheet } from './RoutineList';
import { t } from '../../i18n';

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
    return { routine, items: await routineItems(id), folders: folderNames(await sortedRoutines()) };
  }, [id]);
  const [renaming, setRenaming] = useState(false);
  const [moving, setMoving] = useState(false);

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

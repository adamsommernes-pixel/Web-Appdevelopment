import { requestPersist } from '../../lib/storage';
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Workout } from '../../db/types';
import {
  addExerciseToWorkout,
  deleteWorkout,
  finishWorkout,
  lastSetTime,
  nextPendingSet,
  renameWorkout,
  restore,
  routineChanges,
  updateRoutineFromWorkout,
  setsForWorkout,
  setWorkoutNotes,
  workoutExercises,
  completeSets,
  userEditedSet,
} from '../../db/repo';
import { Button, EmptyState, NumberStepper, Page, Sheet, inputClass } from '../../components/ui';
import { ExerciseCard } from './ExerciseCard';
import { ReorderSheet } from './ReorderSheet';
import { ExercisePicker, useExerciseMap } from './ExercisePicker';
import { stopRest, useNow } from './restTimer';
import { useWakeLock } from './useWakeLock';
import { useSetting } from '../../lib/settings';
import { usePRMap } from '../../lib/prs';
import { dateShort, duration, durationShort, isLongAgo, num, plural, toDisplay } from '../../lib/format';
import { volume } from '../../lib/calc';
import { undoToast } from '../../components/toast';
import { askConfirm } from '../../components/confirm';
import { Icon } from '../../components/Icon';
import { exerciseName } from '../../lib/exerciseName';
import { locale, t } from '../../i18n';

export function ActiveWorkout({ workout }: { workout: Workout }) {
  const navigate = useNavigate();
  const unit = useSetting('unit');
  const exMap = useExerciseMap();
  const prMap = usePRMap();
  const now = useNow(1000);
  const keepAwake = useSetting('keepAwake');
  useWakeLock(keepAwake);
  const wes = useLiveQuery(() => workoutExercises(workout.id), [workout.id], []);
  const sets = useLiveQuery(() => setsForWorkout(workout.id), [workout.id], []);
  const location = useLocation();
  const [picker, setPicker] = useState(false);
  const [reordering, setReordering] = useState(false);
  // Hjem kan sende hit med «avslutt nå» for en glemt økt.
  const [finishing, setFinishing] = useState(() => !!(location.state as { finish?: boolean } | null)?.finish);
  const [name, setName] = useState(workout.name);
  const [notes, setNotes] = useState(workout.notes);
  // Økter startet for lenge siden (glemt eller etterregistrert) får varighet satt for hånd.
  const startMs = new Date(workout.started_at).getTime();
  const longAgo = isLongAgo(workout.started_at, now);
  const [durationMin, setDurationMin] = useState<number | null>(null);
  const lastSet = useLiveQuery(() => lastSetTime(workout.id), [workout.id, sets.length]);
  const suggestedMin = lastSet ? Math.max(10, Math.round((new Date(lastSet).getTime() - startMs) / 60_000 / 5) * 5 + 5) : 60;
  // Etterregistrert økt: settene er huket av nå, så tiden siden start sier ingenting. Bruk 60 min.
  const minutes = durationMin ?? (suggestedMin > 300 ? 60 : suggestedMin);

  // Startet fra en rutine og endret underveis? Da kan rutinen oppdateres når økta lagres.
  const routineChange = useLiveQuery(() => routineChanges(workout.id), [workout.id, sets.length, wes.length]);

  const doneSets = sets.filter((s) => s.completed_at);
  // Sett som trolig er gjort, men ikke huket av: sett du har skrevet tall i, og ferdigfylte rutinesett i en øvelse
  // der du har huket av minst ett sett (det er lett å glemme haken). Øvelser uten ett eneste avhuket sett regnes
  // som hoppet over. Sets that were probably done but not ticked: typed-in sets, and prefilled sets in an
  // exercise where at least one set is ticked. Exercises with no ticked set count as skipped.
  const startedExercises = new Set(doneSets.map((s) => s.workout_exercise_id));
  const forgotten = sets.filter(
    (s) =>
      !s.completed_at &&
      (userEditedSet(s.id) || startedExercises.has(s.workout_exercise_id)) &&
      (s.reps > 0 || (s.distance_km ?? 0) > 0 || Object.values(s.stats ?? {}).some((v) => v > 0)),
  );
  // Per øvelse, i øktas rekkefølge: «Knebøy · 2». Per exercise, in workout order.
  const forgottenByExercise = wes
    .map((we) => ({ we, n: forgotten.filter((s) => s.workout_exercise_id === we.id).length }))
    .filter((x) => x.n > 0);
  const notSaved = sets.length - doneSets.length;
  const vol = volume(sets);

  // «Du er her»: første uferdige set i øvelsesrekkefølge. Etter hvert fullførte set rulles det fram.
  const currentSetId = nextPendingSet(wes, sets)?.id;
  const doneCount = doneSets.length;
  const prevDone = useRef(doneCount);
  useEffect(() => {
    if (doneCount > prevDone.current && currentSetId && !document.activeElement?.matches('input')) {
      document.querySelector(`[aria-current="step"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    prevDone.current = doneCount;
  }, [doneCount, currentSetId]);

  const finish = async () => {
    if (notes !== workout.notes) await setWorkoutNotes(workout.id, notes);
    // Egen tittel på økta; tomt felt beholder det gamle navnet.
    if (name.trim() && name.trim() !== workout.name) await renameWorkout(workout.id, name.trim());
    const endedAt = longAgo ? new Date(startMs + minutes * 60_000).toISOString() : undefined;
    if (await finishWorkout(workout.id, endedAt)) {
      void requestPersist();
      await stopRest();
      setFinishing(false);
      // Endret du økta (øvelser, rekkefølge eller antall sets)? Spør om rutinen skal oppdateres.
      if (routineChange) {
        const save = await askConfirm(
          t(
            `Du endret økta i forhold til rutinen «${routineChange.routineName}». Vil du lagre endringene i rutinen, så er de med neste gang?`,
            `You changed this workout compared to the routine “${routineChange.routineName}”. Save the changes to the routine so they're there next time?`,
          ),
          {
            title: t('Lagre i rutinen?', 'Save to the routine?'),
            confirmLabel: t('Lagre i rutinen', 'Save to routine'),
            cancelLabel: t('Bare denne gangen', 'Just this time'),
            danger: false,
          },
        );
        if (save) await updateRoutineFromWorkout(workout.id);
      }
      navigate(`/summary/${workout.id}`, { replace: true });
    }
  };

  const discard = async () => {
    setFinishing(false);
    const removed = await deleteWorkout(workout.id);
    await stopRest();
    navigate('/', { replace: true });
    undoToast(t('Økta er forkastet', 'Workout discarded'), async () => {
      await restore(removed);
      navigate('/workout');
    });
  };

  return (
    <Page
      title={
        <label className="flex min-w-0 items-center gap-1.5">
          <input
            aria-label={t('Navn på økt', 'Workout name')}
            title={t('Trykk for å gi økta et navn', 'Tap to name the workout')}
            className="min-w-0 flex-1 truncate bg-transparent outline-none focus:text-accent-ink"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name !== workout.name && void renameWorkout(workout.id, name.trim())}
          />
          <Icon name="edit" size={16} className="shrink-0 text-faint" />
        </label>
      }
      actions={
        // Stille til det meste er gjort, så den ikke konkurrerer med «Ferdig»-knappen nederst. Quiet until most is done.
        <Button
          size="sm"
          variant={doneSets.length > 0 && doneSets.length >= sets.length / 2 ? 'primary' : 'secondary'}
          onClick={() => setFinishing(true)}
        >
          {t('Avslutt', 'Finish')}
        </Button>
      }
    >
      {/* Én stille linje: tid, sett og volum, med en hårfin fremdriftsstrek. One quiet line plus a hairline progress. */}
      <p className="tabular text-sm text-pencil">
        {longAgo ? dateShort(workout.started_at) : duration(now - startMs)} · {doneSets.length}/{sets.length} {t('sett', 'sets')} ·{' '}
        {num(toDisplay(vol, unit), 0)} {unit}
      </p>
      <div
        className="mt-2 mb-4 h-px bg-line"
        role="progressbar"
        aria-label={t('Fremdrift i økta', 'Workout progress')}
        aria-valuenow={doneSets.length}
        aria-valuemax={sets.length}
      >
        <div
          className="h-px bg-ink transition-[width] duration-500"
          style={{ width: `${sets.length ? (doneSets.length / sets.length) * 100 : 0}%` }}
        />
      </div>

      {wes.length === 0 ? (
        <EmptyState
          icon="dumbbell"
          title={t('Tom økt', 'Empty workout')}
          text={t('Legg til den første øvelsen for å begynne å logge.', 'Add your first exercise to start logging.')}
        >
          <Button full icon="plus" onClick={() => setPicker(true)}>
            {t('Legg til øvelse', 'Add exercise')}
          </Button>
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-3">
          {wes.map((we, i) => (
            <ExerciseCard
              key={we.id}
              we={we}
              exercise={exMap.get(we.exercise_id)}
              sets={sets.filter((s) => s.workout_exercise_id === we.id)}
              unit={unit}
              prMap={prMap}
              isFirst={i === 0}
              isLast={i === wes.length - 1}
              currentSetId={currentSetId}
            />
          ))}
        </div>
      )}

      {/* Legg til og endre rekkefølge som to stille tekstknapper nederst (tom økt har sin egen store knapp). */}
      {wes.length > 0 && (
        <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
          <button type="button" className="flex min-h-11 items-center gap-1.5 font-medium" onClick={() => setPicker(true)}>
            <Icon name="plus" size={18} />
            {t('Legg til øvelse', 'Add exercise')}
          </button>
          {wes.length > 1 && (
            <button type="button" onClick={() => setReordering(true)} className="min-h-11 text-[15px] font-medium text-accent-ink">
              {t('Endre rekkefølge', 'Reorder')}
            </button>
          )}
        </div>
      )}
      {/* Avbryt økta rett fra skjermen (før lå det bare i Avslutt-arket). Kan angres. Cancel the workout; can be undone. */}
      <div className="mt-6 flex justify-center">
        <button
          type="button"
          className="min-h-11 px-3 text-sm font-medium text-danger"
          onClick={async () => {
            if (
              doneSets.length > 0 &&
              !(await askConfirm(
                t(
                  `Du har fullført ${plural(doneSets.length, 'sett', 'sett')}. Økta forkastes, men du kan angre rett etterpå.`,
                  `You have completed ${plural(doneSets.length, 'set', 'sets')}. The workout is discarded, but you can undo right after.`,
                ),
                {
                  title: t('Avbryte økta?', 'Cancel workout?'),
                  confirmLabel: t('Avbryt økt', 'Cancel workout'),
                  cancelLabel: t('Fortsett økta', 'Keep going'),
                },
              ))
            )
              return;
            await discard();
          }}
        >
          {t('Avbryt økt', 'Cancel workout')}
        </button>
      </div>

      <ReorderSheet open={reordering} onClose={() => setReordering(false)} workoutId={workout.id} wes={wes} exMap={exMap} />

      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        onPick={async (ids) => {
          for (const id of ids) await addExerciseToWorkout(workout.id, id);
        }}
      />

      <Sheet open={finishing} onClose={() => setFinishing(false)} title={t('Avslutt økt', 'Finish workout')}>
        {doneSets.length > 0 && (
          <label className="mb-4 flex flex-col gap-1">
            <span className="text-sm text-muted">{t('Tittel', 'Title')}</span>
            <input
              id="finish-title"
              className={inputClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('F.eks. Tunge bein – ny PR på knebøy', 'E.g. Heavy legs – new squat PR')}
              maxLength={80}
            />
          </label>
        )}
        {forgotten.length > 0 && (
          <div className="mb-4 rounded-xl border border-warn/40 bg-warn/10 px-3.5 py-3" data-forgotten-sets>
            <p className="text-ink">
              {t(
                `${plural(forgotten.length, 'sett', 'sett')} har tall, men er ikke huket av.`,
                `${plural(forgotten.length, 'set has', 'sets have')} numbers but ${forgotten.length === 1 ? "isn't" : "aren't"} ticked off.`,
              )}
            </p>
            <ul className="mt-1.5 text-sm text-muted">
              {forgottenByExercise.map(({ we, n }) => (
                <li key={we.id} className="flex justify-between gap-3">
                  <span className="truncate">{exerciseName(exMap.get(we.exercise_id))}</span>
                  <span className="font-num shrink-0">{plural(n, 'sett', 'sett')}</span>
                </li>
              ))}
            </ul>
            <p className="mt-1.5 text-sm text-muted">
              {forgotten.length === 1
                ? t('Gjorde du det? Hak det av, ellers lagres det ikke.', 'Did you do it? Tick it off, otherwise it is not saved.')
                : t('Gjorde du dem? Hak dem av, ellers lagres de ikke.', 'Did you do them? Tick them off, otherwise they are not saved.')}
            </p>
            <Button
              full
              className="mt-3"
              onClick={async () => {
                await completeSets(forgotten.map((s) => s.id));
                await finish();
              }}
            >
              {t(`Hak av ${forgotten.length} og lagre`, `Tick off ${forgotten.length} and save`)}
            </Button>
          </div>
        )}
        {doneSets.length === 0 ? (
          forgotten.length > 0 ? null : (
            <p className="mb-4 text-muted">
              {t(
                'Du har ikke huket av noen sett ennå. Hak av settene du har gjort, eller forkast økta.',
                'You have not ticked off any sets yet. Tick off the sets you did, or discard the workout.',
              )}
            </p>
          )
        ) : (
          // Tydelig, ikke grått: hva som lagres og hva som forsvinner. Clear, not grey: what is saved and what is not.
          <p className="mb-4 text-ink">
            {t(`${plural(doneSets.length, 'sett', 'sett')} lagres.`, `${plural(doneSets.length, 'set', 'sets')} will be saved.`)}
            {notSaved > 0 &&
              ` ${t(
                `${plural(notSaved, 'sett', 'sett')} uten hake lagres ikke.`,
                `${plural(notSaved, 'set', 'sets')} without a tick ${notSaved === 1 ? 'is' : 'are'} not saved.`,
              )}`}
          </p>
        )}
        {longAgo && (
          <div className="mb-4">
            <div className="mb-1.5 text-sm text-muted">
              {t('Økta startet', 'The workout started')}{' '}
              {new Date(workout.started_at).toLocaleString(locale(), {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })}
              . {t('Hvor lenge varte den?', 'How long did it last?')}
            </div>
            <NumberStepper
              label={t('Varighet', 'Duration')}
              value={minutes}
              step={5}
              min={5}
              max={300}
              onChange={setDurationMin}
              format={(v) => durationShort(v * 60_000)}
            />
          </div>
        )}
        <label className="mb-4 flex flex-col gap-1">
          <span className="text-sm text-muted">{t('Notat (valgfritt)', 'Note (optional)')}</span>
          <textarea
            className={`${inputClass} min-h-20 py-2`}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('Hvordan gikk det?', 'How did it go?')}
          />
        </label>
        <div className="flex flex-col gap-2">
          {/* Med glemte sett er «Hak av og lagre» hovedvalget; dette lagrer bare de avhukede. */}
          <Button
            full
            variant={forgotten.length > 0 ? 'secondary' : 'primary'}
            disabled={doneSets.length === 0}
            onClick={() => void finish()}
          >
            {t('Lagre økt', 'Save workout')}
          </Button>
          <Button full variant="danger" icon="trash" onClick={() => void discard()}>
            {t('Forkast økt', 'Discard workout')}
          </Button>
        </div>
      </Sheet>
    </Page>
  );
}

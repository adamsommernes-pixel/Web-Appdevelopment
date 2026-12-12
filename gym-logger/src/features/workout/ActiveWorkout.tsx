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
import { perHand } from '../../lib/perHand';
import { usePRMap } from '../../lib/prs';
import { dateShort, duration, durationShort, isLongAgo, num, plural, toDisplay } from '../../lib/format';
import { volume } from '../../lib/calc';
import { undoToast } from '../../components/toast';
import { askConfirm } from '../../components/confirm';
import { Icon } from '../../components/Icon';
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
  const firstHand = wes.findIndex((we) => perHand(exMap.get(we.exercise_id)));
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
  // Sett du har skrevet tall i, men ikke huket av: lett å glemme det siste. Ferdigfylte rutinesett teller ikke.
  // Sets you typed numbers into but didn't tick off; prefilled routine sets don't count.
  const forgotten = sets.filter(
    (s) =>
      !s.completed_at && userEditedSet(s.id) && (s.reps > 0 || (s.distance_km ?? 0) > 0 || Object.values(s.stats ?? {}).some((v) => v > 0)),
  );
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
      shortTitle={name}
      title={
        <label className="flex min-w-0 items-center gap-1.5">
          <input
            aria-label={t('Navn på økt', 'Workout name')}
            title={t('Trykk for å gi økta et navn', 'Tap to name the workout')}
            className="min-w-0 flex-1 truncate bg-transparent outline-none focus:text-accent"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name !== workout.name && void renameWorkout(workout.id, name.trim())}
          />
          <Icon name="edit" size={16} className="shrink-0 text-faint" />
        </label>
      }
      actions={
        <Button size="sm" onClick={() => setFinishing(true)}>
          {t('Avslutt', 'Finish')}
        </Button>
      }
    >
      {/* Én stille linje: tid, sett og volum, med en hårfin fremdriftsstrek. One quiet line plus a hairline progress. */}
      <p className="tabular text-sm text-pencil">
        {longAgo ? dateShort(workout.started_at) : duration(now - startMs)} · {doneSets.length}/{sets.length} sets ·{' '}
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
        />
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
              // Manual-merknaden står bare på den første manualøvelsen, ikke på alle. The per-hand note shows once.
              handHint={i === firstHand}
            />
          ))}
        </div>
      )}

      {/* Legg til øvelse som en tydelig knapp, og endre rekkefølge ved siden av. Add exercise as a clear button. */}
      <div className="mt-4 flex items-center gap-2">
        <Button variant="secondary" icon="plus" className="flex-1" onClick={() => setPicker(true)}>
          {t('Legg til øvelse', 'Add exercise')}
        </Button>
        {wes.length > 1 && (
          <Button variant="secondary" onClick={() => setReordering(true)}>
            {t('Endre rekkefølge', 'Reorder')}
          </Button>
        )}
      </div>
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
                  `Du har fullført ${plural(doneSets.length, 'set', 'sets')}. Økta forkastes, men du kan angre rett etterpå.`,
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
                'Du har ikke huket av noen sets ennå. Hak av settene du har gjort, eller forkast økta.',
                'You have not ticked off any sets yet. Tick off the sets you did, or discard the workout.',
              )}
            </p>
          )
        ) : (
          <p className="mb-4 text-muted">
            {plural(doneSets.length, 'set', 'sets')}{' '}
            {t('fullført. Sets som ikke er huket av blir fjernet.', 'done. Sets that are not ticked off will be removed.')}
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
          <Button full disabled={doneSets.length === 0} onClick={() => void finish()}>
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

import { useAutosave } from '../../lib/autosave';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Exercise, ExerciseKind, WorkoutExercise, WorkoutSet } from '../../db/types';
import { SET_TYPES, SET_TYPE_LABEL } from '../../db/types';
import {
  addSet,
  addWarmupSets,
  applyWeightToPending,
  deleteSet,
  halveSetWeights,
  restoreSetWeights,
  lastNotes,
  lastPerformance,
  weightReference,
  moveWorkoutExercise,
  removeWorkoutExercise,
  restore,
  setExerciseNotes,
  setExerciseIncline,
  setExerciseRest,
  swapWorkoutExercise,
  updateSet,
  workoutExercises,
} from '../../db/repo';
import { alternativesFor } from '../../lib/coach';
import type { PRKind } from '../../lib/calc';
import { stepFor, suggestNext, warmupSets } from '../../lib/progression';
import { cleanStats, sportStats, statLabel } from '../../lib/sports';
import { kindColumns } from '../../lib/kinds';
import { ActionList, Button, Card, IconButton, NumberStepper, Sheet } from '../../components/ui';
import { PlateCalculator } from '../../components/PlateCalculator';
import { SwipeToDelete } from '../../components/SwipeToDelete';
import { SET_TYPE_COLOR, setTypeSoft } from '../../lib/setTypes';
import { SUSPICIOUS_KG, perHand, perHandColumn, perHandHint, type PerHand } from '../../lib/perHand';
import { showToast, undoToast } from '../../components/toast';
import { Icon } from '../../components/Icon';
import { saveSetWeight } from './weightGuard';
import { SET_GRID, SetRow } from './SetRow';
import { ExercisePicker } from './ExercisePicker';
import { ExerciseInfoSheet } from '../exercise/ExerciseInfoSheet';
import { startRest } from './restTimer';
import { duration, fromDisplay, num, toDisplay, plural } from '../../lib/format';
import { setSetting, useSetting } from '../../lib/settings';
import { db } from '../../db/dexie';
import { exerciseName } from '../../lib/exerciseName';
import { INCLINE_MAX, INCLINE_MIN, INCLINE_STEP, supportsIncline } from '../../lib/incline';
import { t } from '../../i18n';

/** Knapp som en pille, som hos Hevy (hvile, notat). A pill button. */
const PILL = 'inline-flex min-h-9 items-center gap-1.5 rounded-full bg-raised px-3 text-sm font-medium text-ink active:bg-line';

export function ExerciseCard({
  we,
  exercise,
  sets,
  unit,
  prMap,
  isFirst,
  isLast,
  currentSetId,
  handHint = true,
}: {
  we: WorkoutExercise;
  exercise?: Exercise;
  sets: WorkoutSet[];
  unit: 'kg' | 'lbs';
  prMap: Map<string, PRKind[]>;
  isFirst: boolean;
  isLast: boolean;
  /** Neste set som skal gjøres i hele økta. */
  currentSetId?: string;
  /** Vis manual-merknaden (bare på den første manualøvelsen i økta). Show the per-hand note (first such exercise only). */
  handHint?: boolean;
}) {
  const barWeight = useSetting('barWeight');
  const coach = useSetting('coach');
  const plates = useSetting('plates');
  const kind: ExerciseKind = exercise?.kind ?? 'weight';
  const previous = useLiveQuery(
    async () => (await lastPerformance(we.exercise_id, we.workout_id)).filter((s) => s.set_type !== 'warmup'),
    [we.exercise_id, we.workout_id],
    [],
  );
  // Vektvakta: beste beregnede 1RM fra tidligere økter. Weight guard: best estimated 1RM from earlier workouts.
  const refKg = useLiveQuery(() => weightReference(we.exercise_id, we.workout_id), [we.exercise_id, we.workout_id], 0);
  const previousNote = useLiveQuery(() => lastNotes(we.exercise_id, we.workout_id), [we.exercise_id, we.workout_id], '');
  const [menu, setMenu] = useState(false);
  const [restSheet, setRestSheet] = useState(false);
  const [inclineSheet, setInclineSheet] = useState(false);
  const [inclineValue, setInclineValue] = useState(30);
  const showIncline = supportsIncline(exercise) || typeof we.incline === 'number';
  const openIncline = () => {
    setInclineValue(typeof we.incline === 'number' ? we.incline : 30);
    setInclineSheet(true);
  };
  // Notatet for øvelsen i rutinen økta ble startet fra. Note for this exercise in the workout's routine.
  const routineNote = useLiveQuery(
    async () => {
      const w = await db.workouts.get(we.workout_id);
      if (!w?.routine_id) return '';
      const items = await db.routine_exercises.where('routine_id').equals(w.routine_id).toArray();
      return items.find((x) => !x.deleted && x.exercise_id === we.exercise_id && x.notes?.trim())?.notes?.trim() ?? '';
    },
    [we.workout_id, we.exercise_id],
    '',
  );
  const [rest, setRest] = useState(we.rest_seconds);
  const [editing, setEditing] = useState<WorkoutSet | null>(null);
  const [plateSheet, setPlateSheet] = useState(false);
  const [plateTarget, setPlateTarget] = useState(barWeight);
  const [showNotes, setShowNotes] = useState(!!we.notes);
  const [notes, setNotes] = useState(we.notes);
  const notesSave = useAutosave(600);
  const [info, setInfo] = useState(false);
  const navigate = useNavigate();
  const [swapping, setSwapping] = useState(false);

  // Etter et bytte av øvelse hører notatet til den nye øvelsen.
  useEffect(() => {
    setNotes(we.notes);
    setShowNotes(!!we.notes);
    // Bare ved bytte av øvelse, ikke etter egen autolagring (da ville teksten hoppet).
    // Only when the exercise is swapped, not after our own autosave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [we.exercise_id]);

  const sorted = [...sets].sort((a, b) => a.position - b.position);
  const openRest = () => {
    setRest(we.rest_seconds);
    setRestSheet(true);
  };
  const openPlates = () => {
    const pending = sorted.find((s) => !s.completed_at && s.weight > 0) ?? [...sorted].reverse().find((s) => s.weight > 0);
    setPlateTarget(pending?.weight || barWeight);
    setPlateSheet(true);
  };
  const isWeight = kind === 'weight';
  const barbell = isWeight && exercise?.equipment === 'Stang';
  const pendingWork = sorted.filter((s) => !s.completed_at && s.set_type !== 'warmup');
  const cols = kindColumns(kind, unit, we.exercise_id);
  // Manualer/kettlebells: vekten på én, ikke begge. Mistenkelig tunge vekter får en tydelig advarsel.
  const hand = perHand(exercise);
  const weighted = sorted.filter((s) => s.weight > 0);
  const suspicious = !!hand && weighted.some((s) => s.weight >= SUSPICIOUS_KG);
  // «Skjul» på merknaden gjelder denne og de neste 3 øktene. Advarselen over 50 kg vises alltid.
  const finishedCount = useLiveQuery(async () => (await db.workouts.toArray()).filter((w) => !w.deleted && w.ended_at).length, [], 0);
  const hideUntil = useSetting('perHandHintHideUntil');
  const hintHidden = !suspicious && (!handHint || finishedCount < hideUntil);
  const halve = async () => {
    const prev = await halveSetWeights(weighted.map((s) => s.id));
    undoToast(
      t(`Vektene er delt på to (${plural(prev.length, 'sett', 'sett')})`, `Weights halved (${plural(prev.length, 'set', 'sets')})`),
      () => restoreSetWeights(prev),
    );
  };

  // Progresjon: nådde du målet på alle sett sist, foreslås ett steg tyngre (bare vekt × reps).
  const suggestion = isWeight ? suggestNext(previous, we.target_reps, stepFor(exercise?.equipment, unit)) : null;
  const showSuggestion = suggestion !== null && pendingWork.length > 0 && pendingWork.some((s) => Math.abs(s.weight - suggestion) > 0.001);

  // Oppvarming: bare for stang, og bare før første arbeidssett er gjort.
  const firstWork = sorted.find((s) => s.set_type !== 'warmup' && s.weight > 0);
  const hasWarmups = sorted.some((s) => s.set_type === 'warmup');
  const warmups = barbell && firstWork && !firstWork.completed_at && !hasWarmups ? warmupSets(firstWork.weight, barWeight, plates) : [];

  let workIndex = 0;
  let label = 0;
  let warmIndex = 0;

  return (
    <Card className={`p-2.5 transition-shadow ${sorted.some((s) => s.id === currentSetId) ? 'border-accent/30' : ''}`}>
      <div className="mb-1 flex items-center gap-1 pl-1">
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          onClick={() => navigate(`/exercise/${we.exercise_id}`)}
          aria-label={`${exerciseName(exercise)}: ${t('rekorder, grafer og historikk', 'records, charts and history')}`}
        >
          <h2 className="flex items-center gap-2 truncate text-[17px] font-semibold text-ink">
            <span className="truncate">{exerciseName(exercise)}</span>
          </h2>
        </button>
        {/* Roligere hode: 3D-demo, slik gjør du og platekalkulatoren ligger under ···. Calmer header. */}
        <IconButton icon="more" label={t('Valg for øvelse', 'Exercise options')} onClick={() => setMenu(true)} />
      </div>

      {/* Notatet fra rutinen (f.eks. «8–12 reps»). The routine's note for this exercise. */}
      {routineNote && (
        <p className="mb-1.5 flex items-start gap-2 pl-1 text-sm text-muted" data-routine-note>
          <Icon name="list" size={15} className="mt-0.5 shrink-0 text-faint" />
          <span className="min-w-0 flex-1">{routineNote}</span>
        </p>
      )}

      {/* Knapper som hos Hevy: hvile, notat, vinkel og vektforslag. Ingen ekstra tekst. Pills like Hevy, no extra text. */}
      <div className="mb-2 flex flex-wrap gap-1.5 pl-1" data-exercise-pills>
        {kind !== 'sport' && (
          <button type="button" onClick={openRest} className={PILL} aria-label={t('Hviletid', 'Rest time')}>
            <Icon name="stopwatch" size={16} className="text-muted" />
            {t('Hvile', 'Rest')}: {duration(we.rest_seconds * 1000)}
          </button>
        )}
        <button
          type="button"
          className={PILL}
          aria-pressed={showNotes}
          onClick={() => {
            // Tomt notat og notat fra sist: bruk det igjen. Empty note and one from last time: reuse it.
            if (!showNotes && !notes && previousNote) {
              setNotes(previousNote);
              void setExerciseNotes(we.id, previousNote);
            }
            setShowNotes((v) => !v || !!notes);
          }}
        >
          <Icon name="note" size={16} className="text-muted" />
          {t('Notat', 'Note')}
        </button>
        {/* Benkevinkel for skrå/sittende øvelser (eller når den er satt). Incline for incline/seated exercises. */}
        {showIncline && (
          <button
            type="button"
            onClick={openIncline}
            aria-label={
              typeof we.incline === 'number'
                ? t(`Benkevinkel ${we.incline} grader, endre`, `Incline ${we.incline} degrees, change`)
                : t('Sett benkevinkel', 'Set incline')
            }
            className={PILL}
          >
            <span aria-hidden="true" className="text-pencil">
              ∠
            </span>
            {typeof we.incline === 'number' ? `${we.incline}°` : t('Vinkel', 'Incline')}
          </button>
        )}
        {showSuggestion && (
          <button
            type="button"
            className={PILL}
            onClick={() => void applyWeightToPending(we.id, suggestion)}
            aria-label={t(
              `Bruk forslaget ${num(toDisplay(suggestion, unit))} ${unit}`,
              `Use the suggestion ${num(toDisplay(suggestion, unit))} ${unit}`,
            )}
          >
            <Icon name="up" size={16} className="text-mark" />
            <span className="font-num">
              {num(toDisplay(suggestion, unit))} {unit}
            </span>
          </button>
        )}
      </div>

      {showNotes && (
        <textarea
          aria-label={t('Notat for øvelsen', 'Exercise note')}
          className="mb-2 min-h-11 w-full resize-none rounded-xl bg-raised px-3 py-2 text-sm outline-none placeholder:text-faint focus:border-accent"
          placeholder={t('Notat, f.eks. setehøyde 4', 'Note, e.g. seat height 4')}
          rows={1}
          value={notes}
          onChange={(e) => {
            const v = e.target.value;
            setNotes(v);
            notesSave.schedule(() => void setExerciseNotes(we.id, v));
          }}
          onBlur={notesSave.flush}
        />
      )}

      {hand && !hintHidden && (
        <div
          className={`mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg px-2.5 py-2 text-[13px] ${suspicious ? 'border border-warn/50 bg-warn/10 text-ink' : 'text-muted'}`}
          data-per-hand={suspicious ? 'warn' : 'hint'}
        >
          <Icon name="info" size={14} className={`shrink-0 ${suspicious ? 'text-warn' : 'text-faint'}`} />
          {/* Teksten får hele bredden; knappene brytes til en egen linje når det er trangt. Text gets the full width. */}
          <span className="min-w-[60%] flex-1">
            {suspicious
              ? t(
                  `Over ${num(toDisplay(SUSPICIOUS_KG, unit), 0)} ${unit} per stk? `,
                  `Over ${num(toDisplay(SUSPICIOUS_KG, unit), 0)} ${unit} each? `,
                )
              : ''}
            {perHandHint(hand)}
          </span>
          {weighted.length > 0 && (
            <button type="button" onClick={() => void halve()} className="ml-auto shrink-0 font-semibold text-accent">
              {t('Logget feil? Del på to', 'Logged wrong? Halve it')}
            </button>
          )}
          {!suspicious && (
            <button
              type="button"
              onClick={() => {
                void setSetting('perHandHintHideUntil', finishedCount + 4);
                showToast(t('Skjult for denne og de neste 3 øktene.', 'Hidden for this and the next 3 workouts.'));
              }}
              className="shrink-0 font-semibold text-faint"
            >
              {t('Skjul', 'Hide')}
            </button>
          )}
        </div>
      )}
      <div className={`${SET_GRID} px-1 pb-1 text-[11px] font-semibold text-faint`}>
        <span className="text-center">Set</span>
        <span>{t('Forrige', 'Previous')}</span>
        <span className="text-center">{hand && kind === 'weight' ? perHandColumn(unit) : cols.first}</span>
        <span className="text-center">{cols.second}</span>
        <span />
      </div>
      {/* Settene går kant til kant i kortet, så en fullført rad farges helt ut (som Hevy). Rows span the card. */}
      <div className="-mx-2.5 flex flex-col">
        {sorted.map((s) => {
          const prev = s.set_type === 'warmup' ? undefined : previous[workIndex];
          if (s.set_type !== 'warmup') workIndex++;
          if (s.set_type === 'normal') label++;
          return (
            <SwipeToDelete
              key={s.id}
              onDelete={async () => {
                const removed = await deleteSet(s.id);
                undoToast(t('Settet er slettet', 'Set deleted'), () => restore(removed));
              }}
            >
              <SetRow
                set={s}
                kind={kind}
                perHand={!!hand}
                current={s.id === currentSetId}
                label={
                  s.set_type === 'normal'
                    ? label
                    : s.set_type === 'warmup'
                      ? `${t('oppvarming', 'warm-up')} ${++warmIndex}`
                      : `${label + 1} (${SET_TYPE_LABEL[s.set_type].toLowerCase()})`
                }
                previous={prev}
                refKg={refKg}
                unit={unit}
                prs={prMap.get(s.id)}
                targetReps={s.set_type === 'warmup' ? null : we.target_reps}
                onCompleted={() => kind !== 'sport' && void startRest(we.rest_seconds)}
                onMenu={() => setEditing(s)}
              />
            </SwipeToDelete>
          );
        })}
      </div>
      <Button variant="secondary" icon="plus" full className="mt-2" onClick={() => void addSet(we)}>
        {t('Legg til set', 'Add set')}
      </Button>

      <Sheet open={menu} onClose={() => setMenu(false)} title={exerciseName(exercise)}>
        <ActionList
          grouped
          actions={[
            ...(warmups.length
              ? [
                  {
                    label: `${t('Legg til oppvarming', 'Add warm-up')} (${warmups.map((w) => num(toDisplay(w.weight, unit))).join(' / ')} ${unit})`,
                    icon: 'flame' as const,
                    onClick: () => void addWarmupSets(we, warmups).then(() => setMenu(false)),
                  },
                ]
              : []),
            {
              label: t('Slik gjør du', 'How to'),
              short: t('Slik gjør du', 'How to'),
              tile: true,
              icon: 'book',
              onClick: () => {
                setMenu(false);
                setInfo(true);
              },
            },
            ...(barbell
              ? [
                  {
                    label: t('Platekalkulator', 'Plate calculator'),
                    short: t('Skiver', 'Plates'),
                    tile: true,
                    icon: 'plates' as const,
                    onClick: () => {
                      setMenu(false);
                      openPlates();
                    },
                  },
                ]
              : []),
            // RepGrade Coach: bytt til den nærmeste lignende øvelsen (f.eks. når utstyret er opptatt).
            ...(coach && exercise
              ? [
                  {
                    label: t('Bytt for meg (Coach)', 'Swap for me (Coach)'),
                    icon: 'swap' as const,
                    onClick: async () => {
                      setMenu(false);
                      const taken = (await workoutExercises(we.workout_id)).map((x) => x.exercise_id);
                      const alt = alternativesFor(exercise, await db.exercises.toArray(), taken)[0];
                      if (!alt) {
                        showToast(t('Fant ingen lignende øvelse', 'No similar exercise found'));
                        return;
                      }
                      await swapWorkoutExercise(we.id, alt.id);
                      showToast(t(`Byttet til ${exerciseName(alt)}`, `Swapped to ${exerciseName(alt)}`));
                    },
                  },
                ]
              : []),
            // Vinkel for øvelser som ikke er skrå/sittende fra navnet. Incline for other exercises, from the menu.
            ...(!showIncline
              ? [
                  {
                    label: t('Sett benkevinkel', 'Set incline'),
                    icon: 'up' as const,
                    onClick: () => {
                      setMenu(false);
                      openIncline();
                    },
                  },
                ]
              : []),
            {
              label: t('Bytt øvelse', 'Swap exercise'),
              icon: 'swap',
              onClick: () => {
                setMenu(false);
                setSwapping(true);
              },
            },
            {
              label: showNotes ? t('Skjul notat', 'Hide note') : t('Legg til notat', 'Add note'),
              short: t('Notat', 'Note'),
              tile: true,
              icon: 'note',
              onClick: () => {
                setShowNotes(!showNotes);
                setMenu(false);
              },
            },
            {
              label: t('Endre hviletid', 'Change rest time'),
              short: `${t('Hvile', 'Rest')} ${duration(we.rest_seconds * 1000)}`,
              tile: true,
              icon: 'timer',
              onClick: () => {
                setMenu(false);
                openRest();
              },
            },
            ...(isWeight && !barbell
              ? [
                  {
                    label: t('Platekalkulator', 'Plate calculator'),
                    short: t('Skiver', 'Plates'),
                    tile: true,
                    icon: 'plates' as const,
                    onClick: () => {
                      setMenu(false);
                      openPlates();
                    },
                  },
                ]
              : []),
            ...(!isFirst
              ? [
                  {
                    label: t('Flytt opp', 'Move up'),
                    icon: 'up' as const,
                    onClick: () => void moveWorkoutExercise(we.workout_id, we.id, -1).then(() => setMenu(false)),
                  },
                ]
              : []),
            ...(!isLast
              ? [
                  {
                    label: t('Flytt ned', 'Move down'),
                    icon: 'down' as const,
                    onClick: () => void moveWorkoutExercise(we.workout_id, we.id, 1).then(() => setMenu(false)),
                  },
                ]
              : []),
            {
              label: t('Fjern øvelse', 'Remove exercise'),
              icon: 'trash',
              danger: true,
              onClick: async () => {
                setMenu(false);
                const removed = await removeWorkoutExercise(we.id);
                undoToast(t(`${exerciseName(exercise)} er fjernet`, `${exerciseName(exercise)} removed`), () => restore(removed));
              },
            },
          ]}
        />
      </Sheet>

      <Sheet open={inclineSheet} onClose={() => setInclineSheet(false)} title={t('Benkevinkel', 'Incline')}>
        <p className="mb-3 text-muted">
          {t(
            `Vinkelen på benken eller setet for ${exerciseName(exercise)}. Den huskes til neste gang.`,
            `The bench or seat angle for ${exerciseName(exercise)}. It is remembered for next time.`,
          )}
        </p>
        <NumberStepper
          label={t('Benkevinkel', 'Incline')}
          size="lg"
          value={inclineValue}
          step={INCLINE_STEP}
          min={INCLINE_MIN}
          max={INCLINE_MAX}
          onChange={setInclineValue}
          format={(v) => `${v}°`}
        />
        <div className="mt-4 flex gap-2">
          {typeof we.incline === 'number' && (
            <Button variant="secondary" onClick={() => void setExerciseIncline(we.id, null).then(() => setInclineSheet(false))}>
              {t('Fjern', 'Clear')}
            </Button>
          )}
          <Button className="flex-1" onClick={() => void setExerciseIncline(we.id, inclineValue).then(() => setInclineSheet(false))}>
            {t('Lagre', 'Save')}
          </Button>
        </div>
      </Sheet>

      <Sheet open={restSheet} onClose={() => setRestSheet(false)} title={t('Hviletid', 'Rest time')}>
        <p className="mb-3 text-muted">{t(`Huskes for ${exerciseName(exercise)}.`, `Remembered for ${exerciseName(exercise)}.`)}</p>
        <NumberStepper
          label={t('Hviletid', 'Rest time')}
          size="lg"
          value={rest}
          step={15}
          min={0}
          max={600}
          onChange={setRest}
          format={(v) => (v ? duration(v * 1000) : t('Av', 'Off'))}
        />
        <Button full className="mt-4" onClick={() => void setExerciseRest(we.id, rest).then(() => setRestSheet(false))}>
          {t('Lagre', 'Save')}
        </Button>
      </Sheet>

      <Sheet open={plateSheet} onClose={() => setPlateSheet(false)} title={t('Platekalkulator', 'Plate calculator')}>
        <NumberStepper
          label={t('Målvekt', 'Target weight')}
          size="lg"
          value={toDisplay(plateTarget, unit)}
          step={unit === 'kg' ? 2.5 : 5}
          min={0}
          max={unit === 'kg' ? 500 : 1100}
          onChange={(v) => setPlateTarget(fromDisplay(v, unit))}
          format={(v) => `${num(v)} ${unit}`}
        />
        <div className="mt-4">
          <PlateCalculator targetKg={plateTarget} barKg={barWeight} plates={plates} />
        </div>
        <p className="mt-3 text-[13px] text-faint">
          {t('Stangvekt og skiver endres under Profil → Innstillinger.', 'Bar weight and plates are changed under Profile → Settings.')}
        </p>
      </Sheet>

      <SetEditor set={editing} unit={unit} kind={kind} hand={hand} refKg={refKg} onClose={() => setEditing(null)} />
      {info && exercise && <ExerciseInfoSheet exercise={exercise} onClose={() => setInfo(false)} />}
      <ExercisePicker
        open={swapping}
        single
        title={`${t('Bytt ut', 'Replace')} ${exerciseName(exercise)}`}
        onClose={() => setSwapping(false)}
        onPick={([id]) => void swapWorkoutExercise(we.id, id)}
      />
    </Card>
  );
}

/** Ark for ett set: verdier med hold-inne-knapper, set-type og sletting. Feltene følger øvelsestypen. */
function SetEditor({
  set,
  unit,
  kind,
  hand,
  refKg,
  onClose,
}: {
  set: WorkoutSet | null;
  unit: 'kg' | 'lbs';
  kind: ExerciseKind;
  hand: PerHand | null;
  /** Beste beregnede 1RM før, for vektvakta. */
  refKg: number;
  onClose: () => void;
}) {
  const [first, setFirst] = useState(0);
  const [second, setSecond] = useState(0);
  const [stats, setStats] = useState<Record<string, number>>({});
  const cardio = kind === 'cardio';
  const sport = kind === 'sport';
  useEffect(() => {
    if (set) {
      setFirst(cardio ? (set.distance_km ?? 0) : toDisplay(set.weight, unit));
      setSecond(set.reps);
      setStats(set.stats ?? {});
    }
  }, [set, unit, cardio]);
  if (!set) return null;
  const values = () =>
    sport
      ? { reps: second, stats: cleanStats(stats) }
      : cardio
        ? { distance_km: first, reps: second }
        : { weight: fromDisplay(first, unit), reps: second };
  const save = async () => {
    const kg = fromDisplay(first, unit);
    // Ny vekt går gjennom vektvakta (tak og «skrivefeil?»). A new weight goes through the weight guard.
    if (!sport && !cardio && kg !== set.weight) await saveSetWeight(set, kg, kind === 'weight' ? refKg : 0, unit, { reps: second });
    else await updateSet(set.id, values());
    onClose();
  };
  const cols = kindColumns(kind, unit);
  const firstLabel = cardio
    ? t('Distanse (km)', 'Distance (km)')
    : kind === 'weight'
      ? hand
        ? `${t('Vekt per stk', 'Weight each')} (${unit})`
        : `${t('Vekt', 'Weight')} (${unit})`
      : `${t('Ekstra vekt', 'Extra weight')} (${unit})`;
  const secondLabel = kind === 'time' ? t('Sekunder', 'Seconds') : cardio || sport ? t('Minutter', 'Minutes') : 'Reps';
  return (
    <Sheet open onClose={() => void save()} title={t('Rediger set', 'Edit set')}>
      <div
        className="mb-4 flex items-center gap-2.5 rounded-xl border-l-4 px-3 py-2"
        style={{ borderColor: SET_TYPE_COLOR[set.set_type], background: setTypeSoft(set.set_type, 12) }}
        data-set-type={set.set_type}
      >
        <span className="size-2.5 rounded-full" style={{ background: SET_TYPE_COLOR[set.set_type] }} />
        <span className="text-sm font-semibold" style={{ color: SET_TYPE_COLOR[set.set_type] }}>
          {SET_TYPE_LABEL[set.set_type]}
        </span>
        <span className="text-sm text-muted">{set.completed_at ? t('· fullført', '· done') : t('· ikke fullført', '· not done')}</span>
      </div>
      <div className="grid grid-cols-1 gap-3">
        {/* Sport: minutter og valgfri statistikk, ingen vekt. Sport: minutes and optional stats, no weight. */}
        {sport &&
          sportStats(set.exercise_id).map((st) => (
            <div key={st.key}>
              <div className="mb-1.5 text-sm text-muted">{statLabel(st)}</div>
              <NumberStepper
                label={statLabel(st)}
                value={stats[st.key] ?? 0}
                step={1}
                max={999}
                onChange={(v) => setStats((cur) => ({ ...cur, [st.key]: v }))}
              />
            </div>
          ))}
        <div className={sport ? 'hidden' : ''}>
          <div className="mb-1.5 text-sm text-muted">{firstLabel}</div>
          <NumberStepper
            label={cols.first}
            size="lg"
            value={first}
            step={cardio ? 0.5 : unit === 'kg' ? 2.5 : 5}
            max={cardio ? 200 : unit === 'kg' ? 500 : 1100}
            onChange={setFirst}
            format={(v) => num(v, 2)}
          />
        </div>
        <div>
          <div className="mb-1.5 text-sm text-muted">{secondLabel}</div>
          <NumberStepper
            label={secondLabel}
            size="lg"
            value={second}
            step={kind === 'time' ? 5 : 1}
            max={kind === 'time' ? 3600 : cardio || sport ? 600 : 100}
            onChange={setSecond}
            format={(v) => (kind === 'time' ? duration(v * 1000) : String(v))}
          />
        </div>
      </div>
      <div className="mt-5 mb-2 text-sm text-muted">{t('Type set', 'Set type')}</div>
      <div className="flex flex-wrap gap-2">
        {SET_TYPES.map((type) => {
          const active = set.set_type === type;
          return (
            <button
              key={type}
              type="button"
              aria-pressed={active}
              onClick={() => void updateSet(set.id, { set_type: type, ...values() }).then(onClose)}
              className="flex min-h-9 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors"
              style={{
                borderColor: active ? SET_TYPE_COLOR[type] : 'var(--color-line)',
                background: active ? setTypeSoft(type, 22) : 'var(--color-raised)',
                color: active ? SET_TYPE_COLOR[type] : 'var(--color-muted)',
              }}
            >
              <span className="size-2 rounded-full" style={{ background: SET_TYPE_COLOR[type] }} />
              {SET_TYPE_LABEL[type]}
            </button>
          );
        })}
      </div>
      <div className="mt-6 flex gap-2">
        <Button
          variant="danger"
          icon="trash"
          onClick={async () => {
            const removed = await deleteSet(set.id);
            onClose();
            undoToast(t('Settet er slettet', 'Set deleted'), () => restore(removed));
          }}
        >
          {t('Slett', 'Delete')}
        </Button>
        <Button className="flex-1" onClick={() => void save()}>
          <Icon name="check" /> {t('Lagre', 'Save')}
        </Button>
      </div>
    </Sheet>
  );
}

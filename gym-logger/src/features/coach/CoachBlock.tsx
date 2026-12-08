import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui';
import { useExerciseMap } from '../workout/ExercisePicker';
import { exerciseName } from '../../lib/exerciseName';
import { num, toDisplay } from '../../lib/format';
import { getSetting, setSetting, useSetting } from '../../lib/settings';
import type { CoachPlan, PlannedExercise } from '../../lib/coach';
import { startCoachWorkout } from './actions';
import { undoKey } from './useCoach';
import { t } from '../../i18n';

/** Hvorfor Coach endret noe, i én kort setning. Why Coach changed something, in one short sentence. */
export function changeText(e: PlannedExercise, unit: 'kg' | 'lbs', nameOf: (id: string) => string): string | null {
  if (!e.change) return null;
  const kg = (v: number) => `${num(toDisplay(v, unit))} ${unit}`;
  const from = e.change.from;
  switch (e.change.kind) {
    case 'heavier':
      return t(
        `+${kg((e.weight ?? 0) - Number(from))}: du klarte alle repsene sist`,
        `+${kg((e.weight ?? 0) - Number(from))}: you hit all your reps last time`,
      );
    case 'more-reps':
      return t(`Sikt på ${e.reps} reps (${from} sist)`, `Aim for ${e.reps} reps (${from} last time)`);
    case 'deload':
      return t('10 % lettere etter to tunge økter, så bygger vi opp igjen', '10 % lighter after two tough sessions, then we build back up');
    case 'rotated':
      return t(`Variasjon: byttet fra ${nameOf(String(from))}`, `Variety: swapped from ${nameOf(String(from))}`);
    case 'new':
      return t('Ny: velg en vekt du klarer med god teknikk', 'New: pick a weight you can lift with good form');
  }
}

/** Coach på Hjem: dagens økt, hva som er endret og hvorfor, og «Start». RepGrade Coach on Home. */
export function CoachBlock({ plan }: { plan: CoachPlan }) {
  const navigate = useNavigate();
  const unit = useSetting('unit');
  const exMap = useExerciseMap();
  const nameOf = (id: string) => exerciseName(exMap.get(id));
  // «Ny øvelse» står ved øvelsen («velg vekt»), ikke i endringslista. New exercises are marked inline, not listed.
  const changes = plan.exercises.filter((e) => e.change && e.change.kind !== 'new');
  const undo = async (e: PlannedExercise) => {
    const list = await getSetting('coachUndo');
    await setSetting('coachUndo', [...list, undoKey(plan, e)]);
  };
  return (
    <section className="home-block" aria-labelledby="coach-title" data-coach>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[15px] font-semibold text-muted">RepGrade Coach</span>
        <span className="truncate text-[13px] text-pencil">{plan.programName}</span>
      </div>
      <h2 id="coach-title" className="mt-1 text-2xl font-bold">
        {plan.dayName}
      </h2>
      <ol className="mt-2 divide-y divide-rule">
        {plan.exercises.map((e) => (
          <li key={e.baseId} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
            <span className="truncate">{nameOf(e.exerciseId)}</span>
            <span className="font-num shrink-0 text-pencil">
              {e.sets} × {e.reps}
              {e.weight !== null && e.weight > 0
                ? ` · ${num(toDisplay(e.weight, unit))} ${unit}`
                : e.change?.kind === 'new'
                  ? ` · ${t('velg vekt', 'pick weight')}`
                  : ''}
            </span>
          </li>
        ))}
      </ol>
      {changes.length > 0 && (
        <div className="mt-3">
          <h3 className="text-[15px] font-semibold text-muted">{t('Endret av Coach', 'Changed by Coach')}</h3>
          <ul className="mt-1">
            {changes.map((e) => (
              <li key={e.baseId} className="flex items-start gap-3 py-1 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="text-ink">{nameOf(e.exerciseId)}</span>{' '}
                  <span className="text-pencil">{changeText(e, unit, nameOf)}</span>
                </span>
                {e.change?.kind !== 'new' && (
                  <button
                    type="button"
                    onClick={() => void undo(e)}
                    className="min-h-8 shrink-0 text-sm font-medium text-accent-ink"
                    aria-label={`${t('Angre', 'Undo')}: ${nameOf(e.exerciseId)}`}
                  >
                    {t('Angre', 'Undo')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <Button
        full
        icon="play"
        className="mt-4 min-h-14 text-lg"
        onClick={async () => {
          await startCoachWorkout(plan);
          navigate('/workout');
        }}
      >
        {t('Start med Coach', 'Start with Coach')}
      </Button>
      <button
        type="button"
        className="mt-3 block w-full text-center text-sm font-medium text-accent-ink"
        onClick={() => navigate('/coach')}
      >
        {t('Se hele planen', 'See the whole plan')}
      </button>
    </section>
  );
}

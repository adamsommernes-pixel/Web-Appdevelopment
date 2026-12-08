import { useNavigate } from 'react-router-dom';
import { Button, IconButton, Page } from '../../components/ui';
import { useExerciseMap } from '../workout/ExercisePicker';
import { exerciseName } from '../../lib/exerciseName';
import { num, toDisplay } from '../../lib/format';
import { getSetting, setSetting, useSetting } from '../../lib/settings';
import { getActiveWorkout } from '../../db/repo';
import { showInfo } from '../../components/confirm';
import type { CoachPlan } from '../../lib/coach';
import { enableCoach, startCoachWorkout } from './actions';
import { useCoachProgram } from './useCoach';
import { t } from '../../i18n';

/**
 * RepGrade Coach: hele programmet på én side. Alle dagene med øvelser, sett, reps og vekt, hvilken som står for tur,
 * og brukeren kan endre rekkefølgen, velge neste dag eller starte en hvilken som helst dag.
 * The whole Coach program: every day, which is next, reorder, pick next, or start any day.
 */
export function CoachPage() {
  const navigate = useNavigate();
  const coach = useSetting('coach');
  const unit = useSetting('unit');
  const exMap = useExerciseMap();
  const program = useCoachProgram();
  const orders = useSetting('coachOrder');

  if (coach === null || program === null) {
    return (
      <Page title="RepGrade Coach" back>
        <p className="text-muted">
          {t(
            'Coach lager hver økt for deg og øker vekten når du er klar. Slå den på for å se planen.',
            'Coach builds each workout for you and adds weight when you are ready. Turn it on to see the plan.',
          )}
        </p>
        <Button full className="mt-4" onClick={() => void enableCoach()}>
          {t('Slå på RepGrade Coach', 'Turn on RepGrade Coach')}
        </Button>
      </Page>
    );
  }
  if (!program)
    return (
      <Page title="RepGrade Coach" back>
        {null}
      </Page>
    );

  const names = program.days.map((d) => d.dayName);
  const saveOrder = async (order: string[]) => {
    const all = await getSetting('coachOrder');
    await setSetting('coachOrder', { ...all, [program.programId]: order });
  };
  const move = (i: number, dir: -1 | 1) => {
    const order = [...names];
    [order[i], order[i + dir]] = [order[i + dir], order[i]];
    void saveOrder(order);
  };
  const makeNext = (day: string) => void setSetting('coachNext', { day, at: new Date().toISOString() });
  const start = async (plan: CoachPlan) => {
    if (await getActiveWorkout()) {
      await showInfo(t('Du har allerede en økt i gang.', 'You already have a workout in progress.'));
      navigate('/workout');
      return;
    }
    await startCoachWorkout(plan);
    navigate('/workout');
  };
  const custom = !!orders[program.programId]?.length;
  const resetOrder = async () => {
    const { [program.programId]: _drop, ...rest } = await getSetting('coachOrder');
    await setSetting('coachOrder', rest);
  };

  return (
    <Page title="RepGrade Coach" back>
      <p className="text-sm text-muted" data-coach-page>
        <span className="font-semibold text-ink">{program.programName}</span>
        {' · '}
        {t(`${names.length} dager`, `${names.length} days`)}
      </p>
      <p className="mt-2 text-sm text-pencil">{t('Endre rekkefølgen med pilene.', 'Change the order with the arrows.')}</p>

      <ol className="mt-4 flex flex-col gap-3">
        {program.days.map((day, i) => {
          const next = i === program.nextIndex;
          return (
            <li key={day.dayName} className={`home-block ${next ? 'border-ink/60' : ''}`} data-coach-day={day.dayName}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <span className="font-num text-[13px] text-pencil">
                    {t('Dag', 'Day')} {i + 1}
                    {next && <span className="ml-2 font-sans font-semibold text-ink">· {t('Står for tur', 'Up next')}</span>}
                  </span>
                  <h2 className="text-lg font-bold">{day.dayName}</h2>
                </div>
                <div className="-mr-2 flex">
                  <IconButton
                    icon="up"
                    label={`${t('Flytt opp', 'Move up')}: ${day.dayName}`}
                    disabled={i === 0}
                    className="disabled:opacity-25"
                    onClick={() => move(i, -1)}
                  />
                  <IconButton
                    icon="down"
                    label={`${t('Flytt ned', 'Move down')}: ${day.dayName}`}
                    disabled={i === names.length - 1}
                    className="disabled:opacity-25"
                    onClick={() => move(i, 1)}
                  />
                </div>
              </div>
              <ol className="mt-1 divide-y divide-rule">
                {day.exercises.map((e) => (
                  <li key={e.baseId} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
                    <span className="truncate">{exerciseName(exMap.get(e.exerciseId))}</span>
                    <span className="font-num shrink-0 text-pencil">
                      {e.sets} × {e.reps}
                      {e.weight !== null ? ` · ${num(toDisplay(e.weight, unit))} ${unit}` : ''}
                    </span>
                  </li>
                ))}
              </ol>
              <div className="mt-3 flex gap-2">
                <Button variant={next ? 'primary' : 'secondary'} icon="play" className="flex-1" onClick={() => void start(day)}>
                  {next ? t('Start', 'Start') : t('Start nå', 'Start now')}
                </Button>
                {!next && (
                  <Button variant="secondary" className="flex-1" onClick={() => makeNext(day.dayName)}>
                    {t('Gjør til neste', 'Make next')}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {custom && (
        <button type="button" className="mt-4 text-sm font-medium text-accent-ink" onClick={() => void resetOrder()}>
          {t('Tilbakestill rekkefølgen', 'Reset the order')}
        </button>
      )}
    </Page>
  );
}

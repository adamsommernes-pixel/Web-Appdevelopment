import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { useUser } from '../../auth/AuthProvider';
import { db } from '../../db/dexie';
import { getActiveWorkout, getProfile, nextRoutine, routineItems, startWorkout } from '../../db/repo';
import { Button, Card } from '../../components/ui';
import { WeekStrip } from '../../components/widgets';
import { Icon } from '../../components/Icon';
import { useExerciseMap } from '../workout/ExercisePicker';
import { openStartSheet } from '../workout/StartSheet';
import { useNow } from '../workout/restTimer';
import { useSetting } from '../../lib/settings';
import { thisWeekCount, trainedDaysThisWeek, weekStreak, weeklySeries } from '../../lib/stats';
import { dateShort, duration, isLongAgo, num, toDisplay, plural } from '../../lib/format';
import { InstallHint } from '../profile/InstallHint';
import { BackupReminder } from './BackupReminder';
import { DomainBanner } from './DomainBanner';
import { PushOnboard } from '../../components/PushPrompt';
import { ProgramsBanner } from './ProgramsBanner';
import { ImportBanner } from './ImportBanner';
import { RoutinesSection } from './RoutinesSection';
import { exerciseName } from '../../lib/exerciseName';
import { kindOf } from '../../lib/kinds';
import { locale, t } from '../../i18n';
import { useStrength } from '../../lib/strengthLive';
import { LevelBadge } from '../level/LevelBadge';
import { CoachBlock } from '../coach/CoachBlock';
import { FoodBlock } from '../food/FoodBlock';
import { useCoachPlan } from '../coach/useCoach';

function greeting(d = new Date()) {
  const h = d.getHours();
  if (h < 5) return t('God natt', 'Good night');
  if (h < 10) return t('God morgen', 'Good morning');
  if (h < 17) return t('Hei', 'Hi');
  return t('God kveld', 'Good evening');
}

export function Home() {
  const user = useUser();
  const navigate = useNavigate();
  const unit = useSetting('unit');
  const exMap = useExerciseMap();
  const profile = useLiveQuery(() => getProfile(user.id), [user.id]);
  const active = useLiveQuery(() => getActiveWorkout(), []);
  const now = useNow(1000, !!active);
  const [keepGoing, setKeepGoing] = useState(false);
  const data = useLiveQuery(async () => {
    const workouts = await db.workouts.toArray();
    const sets = (await db.sets.toArray()).filter((s) => !s.deleted && s.completed_at);
    const next = await nextRoutine();
    return { workouts, sets, next, nextItems: next ? await routineItems(next.id) : [] };
  }, []);

  const target = profile?.weekly_target ?? 3;
  const stats = useMemo(() => {
    if (!data) return null;
    const today = (new Date().getDay() + 6) % 7;
    const [last, week] = weeklySeries(data.workouts, data.sets, 2);
    return {
      lastWeek: last.workouts,
      count: thisWeekCount(data.workouts),
      days: trainedDaysThisWeek(data.workouts),
      today,
      streak: weekStreak(data.workouts, target),
      volume: week.volume,
    };
  }, [data, target]);

  const strength = useStrength();
  const coachPlan = useCoachPlan();
  const first = (profile?.name || user.name).split(' ')[0];

  return (
    <div className="mx-auto w-full max-w-xl">
      {/* Bare dagen: dato, hilsen og nivå som én tekstlinje. Just the day: date, greeting and level. */}
      <header className="pt-safe px-5">
        <div className="pt-6">
          <h1 className="text-[2rem] leading-tight font-bold tracking-tight first-letter:uppercase">
            {new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })}
          </h1>
          <p className="mt-0.5 text-[17px] text-muted">
            {greeting()}, {first}
          </p>
        </div>
      </header>

      <main className="flex flex-col gap-4 px-4 pt-6 pb-44">
        {/* Styrkenivået først: det RepGrade handler om. The strength level first. */}
        {strength && <LevelBadge strength={strength.profile} />}

        {active && isLongAgo(active.started_at, now) && !keepGoing && (
          <Card className="border-warn/40 p-3.5">
            <div className="flex items-start gap-3">
              <Icon name="timer" className="mt-0.5 shrink-0 text-warn" />
              <div className="flex-1">
                <h2 className="font-semibold">{t('Glemte du å avslutte?', 'Forgot to finish?')}</h2>
                <p className="mt-0.5 text-sm text-muted">
                  «{active.name}» {t('startet', 'started')}{' '}
                  {new Date(active.started_at).toLocaleString(locale(), {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                  .
                </p>
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <Button className="flex-1" onClick={() => navigate('/workout', { state: { finish: true } })}>
                {t('Avslutt økta', 'Finish workout')}
              </Button>
              <Button variant="secondary" className="flex-1" onClick={() => setKeepGoing(true)}>
                {t('Fortsett', 'Keep going')}
              </Button>
            </div>
          </Card>
        )}

        {active && (
          <button type="button" onClick={() => navigate('/workout')} className="press home-block flex items-center gap-3 text-left">
            <span className="grid size-11 place-items-center rounded-full border-2 border-mark text-mark-ink">
              <Icon name="play" />
            </span>
            <span className="flex-1">
              <span className="block text-sm text-muted">{t('Økt pågår', 'Workout in progress')}</span>
              <span className="block text-lg font-bold">{active.name}</span>
            </span>
            <span className="font-num text-2xl font-bold">
              {isLongAgo(active.started_at, now) ? dateShort(active.started_at) : duration(now - new Date(active.started_at).getTime())}
            </span>
          </button>
        )}

        {/* RepGrade Coach (når slått på) lager dagens økt i stedet for neste rutine. Coach replaces the next routine. */}
        {!active && coachPlan && <CoachBlock plan={coachPlan} />}

        {!active && !coachPlan && data?.next && (
          // Neste økt: hovedsaken på siden, med øvelsene som linjer i loggen. The main thing on the page.
          <section className="home-block" aria-labelledby="next-workout">
            <div className="text-[15px] font-semibold text-muted">{t('Neste økt', 'Next workout')}</div>
            <h2 id="next-workout" className="mt-1 text-2xl font-bold">
              {data.next.name}
            </h2>
            {/* Start-knappen rett under navnet, så den synes uten å rulle. Start right under the name, visible without scrolling. */}
            <Button
              full
              icon="play"
              className="mt-3 min-h-14 text-lg"
              disabled={!data.nextItems.length}
              onClick={async () => {
                await startWorkout({ routineId: data.next!.id });
                navigate('/workout');
              }}
            >
              {t('Start', 'Start')} {data.next.name}
            </Button>
            <ol className="mt-3 divide-y divide-rule">
              {data.nextItems.slice(0, 6).map((i) => (
                <li key={i.id} className="flex items-baseline justify-between gap-3 py-2.5 text-[15px]">
                  <span className="truncate">{exerciseName(exMap.get(i.exercise_id))}</span>
                  <span className="font-num shrink-0 text-pencil">
                    {i.target_sets} × {i.target_reps}
                    {kindOf(i.exercise_id) === 'time' ? ' s' : kindOf(i.exercise_id) === 'cardio' ? ' min' : ''}
                  </span>
                </li>
              ))}
              {data.nextItems.length > 6 && (
                <li className="py-1.5 text-sm text-pencil">
                  {t(`+ ${data.nextItems.length - 6} til`, `+ ${data.nextItems.length - 6} more`)}
                </li>
              )}
            </ol>
          </section>
        )}

        {/* Beskjeder (backup, import, installer) etter neste økt, så Start-knappen synes uten å rulle.
            Notices come after the next workout, so the Start button is visible without scrolling. */}
        <div className="home-notices home-block flex flex-col empty:hidden" data-home-notices>
          <DomainBanner />
          <BackupReminder />
          <ImportBanner />
          <ProgramsBanner days={target} />
          <InstallHint />
        </div>

        <FoodBlock />

        {/* Uka som én linje: tre tall og sju dager. The week as one ruled line: three figures and seven days. */}
        <section className="home-block" aria-labelledby="week-title">
          <h2 id="week-title" className="text-[15px] font-semibold text-muted">
            {t('Denne uka', 'This week')}
          </h2>
          <div className="mt-2 grid grid-cols-3 divide-x divide-line">
            <div
              className="pr-2"
              role="img"
              aria-label={t(
                `${stats?.count ?? 0} av ${plural(target, 'økt', 'økter')} denne uka`,
                `${stats?.count ?? 0} of ${plural(target, 'workout', 'workouts')} this week`,
              )}
            >
              {/* Nøkkeltallet i aksentfargen. The key number in the accent colour. */}
              <div className="font-num text-[28px] font-bold text-accent-ink">
                {stats?.count ?? 0}
                <span className="text-base font-semibold text-pencil">/{target}</span>
              </div>
              <div className="text-[13px] text-muted">{t('økter', 'workouts')}</div>
            </div>
            <div className="px-3">
              <div className="font-num text-[28px] font-bold">{stats?.streak ?? 0}</div>
              <div className="text-[13px] text-muted">
                {stats?.streak === 1 ? t('uke på rad', 'week in a row') : t('uker på rad', 'weeks in a row')}
              </div>
            </div>
            {/* Tom uke så langt: vis forrige uke i stedet for «0 kg løftet». Empty week so far: show last week. */}
            {stats && stats.count === 0 && stats.volume === 0 ? (
              <div className="pl-3">
                <div className="font-num text-[28px] font-bold">
                  {stats.lastWeek}
                  <span className="text-base font-semibold text-pencil">/{target}</span>
                </div>
                <div className="text-[13px] text-muted">{t('forrige uke', 'last week')}</div>
              </div>
            ) : (
              <div className="pl-3">
                <div className="font-num text-[28px] font-bold">{num(toDisplay(stats?.volume ?? 0, unit), 0)}</div>
                <div className="text-[13px] text-muted">
                  {unit} {t('løftet', 'lifted')}
                </div>
              </div>
            )}
          </div>
          <div className="mt-3">
            <WeekStrip trained={stats?.days ?? Array(7).fill(false)} today={stats?.today ?? 0} />
          </div>
          {stats && stats.count >= target && (
            <p className="mt-2 text-sm text-mark-strong">{t('Ukemålet er nådd.', 'Weekly goal reached.')}</p>
          )}
        </section>

        {!active && !coachPlan && !data?.next && (
          <Button full icon="plus" className="min-h-14 text-lg" onClick={() => openStartSheet()}>
            {t('Start økt', 'Start workout')}
          </Button>
        )}

        <RoutinesSection />
      </main>
      <PushOnboard workoutActive={!!active} eligible={!!data?.workouts.some((w) => !w.deleted && w.ended_at)} />
    </div>
  );
}

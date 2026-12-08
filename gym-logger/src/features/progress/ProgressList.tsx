import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../../db/dexie';
import { Chip, EmptyState, Page, SegmentThumb } from '../../components/ui';
import { BarTrend } from '../../components/charts';
import { Icon } from '../../components/Icon';
import { useExerciseMap } from '../workout/ExercisePicker';
import { useSetting } from '../../lib/settings';
import { best1RM, countsAsWork } from '../../lib/calc';
import { RangePicker, useRange } from '../../components/RangePicker';
import { inRange, periodSeries, rangeBounds, startOfWeek, weeklyAverage, yearsWithData } from '../../lib/range';
import { StatCard } from '../../components/StatCard';
import { dateShort, duration, num, plural, toDisplay } from '../../lib/format';
import { kindOf } from '../../lib/kinds';
import { type ExerciseKind, type WorkoutSet } from '../../db/types';
import { exerciseName } from '../../lib/exerciseName';
import { t } from '../../i18n';
import { isRanked } from '../../lib/strength';
import { ProgressTabs } from './ProgressTabs';
import { BodyAndRecords } from './BodyAndRecords';
import { BarbellSpine } from './BarbellSpine';

type View = 'duration' | 'volume' | 'workouts';
/** Fanene på Fremgang. The tabs on Progress. */
type Tab = 'overview' | 'main' | 'all';

/** Nøkkeltallet som vises per øvelse i lista, tilpasset øvelsestypen. */
function bestFor(kind: ExerciseKind, list: WorkoutSet[], unit: 'kg' | 'lbs') {
  const maxReps = Math.max(...list.map((s) => s.reps));
  switch (kind) {
    case 'bodyweight':
      return { value: String(maxReps), label: t('flest reps', 'most reps') };
    case 'time':
      return { value: duration(maxReps * 1000), label: t('lengste', 'longest') };
    case 'cardio':
      return { value: num(Math.max(...list.map((s) => s.distance_km ?? 0)), 1), label: t('lengst km', 'longest km') };
    default:
      return { value: num(toDisplay(best1RM(list), unit), 0), label: `1RM ${unit}` };
  }
}

/** Fanene i rekkefølge, for markeringen som glir. Tab order, for the sliding highlight. */
const PROGRESS_TABS: readonly Tab[] = ['overview', 'main', 'all'];

export function ProgressList() {
  const navigate = useNavigate();
  const unit = useSetting('unit');
  const exMap = useExerciseMap();
  const [group, setGroup] = useState<string | null>(null);
  const [view, setView] = useState<View>('duration');
  // Fanen ligger i adressen (?vis=hoved), så «Tilbake» fra en øvelse kommer til samme fane.
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('vis') === 'hoved' ? 'main' : params.get('vis') === 'alle' ? 'all' : 'overview';
  const setTab = (v: Tab) => setParams(v === 'overview' ? {} : { vis: v === 'main' ? 'hoved' : 'alle' }, { replace: true });
  const data = useLiveQuery(async () => {
    const sets = (await db.sets.toArray()).filter((s) => !s.deleted && countsAsWork(s));
    const workouts = await db.workouts.toArray();
    const bw = (await db.bodyweights.toArray()).filter((b) => !b.deleted).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    return { sets, workouts, bw };
  }, []);
  const sets = useMemo(() => data?.sets ?? [], [data]);

  const [range, setRange] = useRange();
  const bounds = useMemo(() => rangeBounds(range), [range]);
  const years = useMemo(() => yearsWithData((data?.workouts ?? []).map((w) => w.started_at)), [data]);
  const series = useMemo(() => (data ? periodSeries(data.workouts, data.sets, range) : []), [data, range]);
  const inPeriod = useMemo(() => sets.filter((s) => inRange(s.completed_at, bounds)), [sets, bounds]);
  const perBucket =
    bounds.bucket === 'day' ? t('per dag', 'per day') : bounds.bucket === 'week' ? t('per uke', 'per week') : t('per måned', 'per month');
  // Snitt per hel uke i perioden, til forklaringen under grafen. Average per whole week, for the line under the chart.
  const average = useMemo(
    () =>
      weeklyAverage(
        series,
        (w) => (view === 'duration' ? w.minutes / 60 : view === 'volume' ? toDisplay(w.volume, unit) : w.workouts),
        bounds.from,
      ),
    [series, view, unit, bounds.from],
  );
  // Nøkkeltallet øverst: denne uka, som i grafen. The headline: this week.
  const thisWeek = useMemo(() => {
    const now = Date.now();
    return periodSeries(data?.workouts ?? [], data?.sets ?? [], { kind: '7d' }, now)
      .filter((d) => d.start >= startOfWeek(now))
      .reduce((a, d) => ({ minutes: a.minutes + d.minutes, volume: a.volume + d.volume, workouts: a.workouts + d.workouts }), {
        minutes: 0,
        volume: 0,
        workouts: 0,
      });
  }, [data]);

  const rows = useMemo(() => {
    const by = new Map<string, WorkoutSet[]>();
    for (const s of inPeriod) {
      const l = by.get(s.exercise_id) ?? [];
      l.push(s);
      by.set(s.exercise_id, l);
    }
    return [...by.entries()]
      .map(([id, list]) => ({
        id,
        exercise: exMap.get(id),
        last: list.reduce((m, s) => (s.completed_at! > m ? s.completed_at! : m), ''),
        sessions: new Set(list.map((s) => s.workout_id)).size,
        best: bestFor(kindOf(id), list, unit),
      }))
      .filter((r) => r.exercise && (tab === 'main' ? isRanked(r.id) : !group || r.exercise.muscle_group === group))
      .sort((a, b) => (a.last < b.last ? 1 : -1));
  }, [inPeriod, exMap, group, unit, tab]);

  const groups = useMemo(
    () => [...new Set(sets.map((s) => exMap.get(s.exercise_id)?.muscle_group).filter(Boolean))] as string[],
    [sets, exMap],
  );

  const bodyweightLink = (
    <Link to="/bodyweight" className="press mt-6 mb-2 flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 active:bg-raised">
      <Icon name="scale" size={20} className="text-faint" />
      <span className="flex-1">
        <span className="block">{t('Kroppsvekt', 'Bodyweight')}</span>
        <span className="block text-sm text-pencil">
          {data?.bw
            ? `${t('Sist', 'Last')}: ${num(toDisplay(data.bw.weight_kg, unit))} ${unit}, ${dateShort(data.bw.date)}`
            : t('Ikke logget ennå', 'Not logged yet')}
        </span>
      </span>
      <Icon name="chevron" size={18} className="text-faint" />
    </Link>
  );

  return (
    <Page title={t('Fremgang', 'Progress')}>
      <ProgressTabs />
      <div
        role="tablist"
        aria-label={t('Vis', 'Show')}
        className="relative mb-4 grid grid-cols-3 bg-raised rounded-xl p-1"
        data-progress-tabs
      >
        <SegmentThumb index={PROGRESS_TABS.indexOf(tab)} count={3} />
        {(
          [
            ['overview', t('Oversikt', 'Overview')],
            ['main', t('Hovedløft', 'Main lifts')],
            ['all', t('Alle øvelser', 'All exercises')],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`relative z-10 min-h-10 rounded-lg text-sm font-semibold transition-colors ${tab === id ? 'text-ink' : 'text-muted'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {data && sets.length === 0 ? (
        <>
          <EmptyState
            icon="chart"
            title={t('Ingen data ennå', 'No data yet')}
            text={t(
              'Når du har logget noen økter ser du grafer, rekorder og fordeling på muskelgrupper her.',
              'Once you have logged a few workouts you will see charts, records and muscle group split here.',
            )}
          />
          {tab === 'overview' && bodyweightLink}
        </>
      ) : (
        <>
          {tab === 'overview' ? (
            <>
              <StatCard
                value={
                  view === 'duration'
                    ? `${num(thisWeek.minutes / 60, 1)} ${Math.round(thisWeek.minutes / 6) === 10 ? t('time', 'hour') : t('timer', 'hours')}`
                    : view === 'volume'
                      ? `${num(toDisplay(thisWeek.volume, unit), 0)} ${unit}`
                      : plural(thisWeek.workouts, t('økt', 'workout'), t('økter', 'workouts'))
                }
                caption={t('denne uka', 'this week')}
                right={<RangePicker value={range} onChange={setRange} years={years} />}
                pills={[
                  { key: 'duration', label: t('Tid', 'Duration') },
                  { key: 'volume', label: t('Volum', 'Volume') },
                  { key: 'workouts', label: t('Økter', 'Workouts') },
                ]}
                active={view}
                onPick={setView}
              >
                <BarTrend
                  data={series.map((w) => ({
                    x: w.x,
                    y:
                      view === 'duration'
                        ? Math.round((w.minutes / 60) * 10) / 10
                        : view === 'volume'
                          ? Math.round(toDisplay(w.volume, unit))
                          : w.workouts,
                  }))}
                  label={`${view === 'duration' ? t('Tid', 'Duration') : view === 'volume' ? t('Volum', 'Volume') : t('Økter', 'Workouts')} ${perBucket}`}
                  unit={view === 'duration' ? t('t', 'hrs') : view === 'volume' ? unit : t('økter', 'workouts')}
                  decimals={view === 'duration' ? 1 : 0}
                  tick={view === 'duration' ? (v) => `${v} ${t('t', v === 1 ? 'hr' : 'hrs')}` : undefined}
                />
                {/* Hva søylene viser, og snittet per uke. What the bars show, and the weekly average. */}
                <p className="mt-2 text-[13px] leading-snug text-pencil" data-chart-help>
                  {view === 'duration'
                    ? t(
                        'Hver søyle er én uke (mandag–søndag): hvor mange timer du trente.',
                        'Each bar is one week (Monday–Sunday): how many hours you trained.',
                      )
                    : view === 'volume'
                      ? t(
                          'Hver søyle er én uke (mandag–søndag): samlet vekt løftet (kg × reps).',
                          'Each bar is one week (Monday–Sunday): total weight lifted (kg × reps).',
                        )
                      : t(
                          'Hver søyle er én uke (mandag–søndag): hvor mange økter du fullførte.',
                          'Each bar is one week (Monday–Sunday): how many workouts you finished.',
                        )}{' '}
                  {average > 0 && (
                    <span className="text-muted">
                      {t('Snitt', 'Average')}:{' '}
                      <span className="font-num font-semibold text-ink">
                        {view === 'duration'
                          ? `${num(average, 1)} ${t('t', 'hrs')}`
                          : view === 'volume'
                            ? `${num(average, 0)} ${unit}`
                            : `${num(average, 1)} ${average === 1 ? t('økt', 'workout') : t('økter', 'workouts')}`}
                      </span>{' '}
                      {t('per uke', 'per week')}.
                    </span>
                  )}
                </p>
              </StatCard>
              <BarbellSpine />
              <BodyAndRecords range={range} />
              {bodyweightLink}
            </>
          ) : (
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-sm text-pencil">
                {tab === 'main' ? t('Teller i styrkenivået · beste 1RM', 'Count toward your level · best 1RM') : null}
              </span>
              <RangePicker value={range} onChange={setRange} years={years} />
            </div>
          )}

          {tab !== 'overview' && (
            <>
              {rows.length === 0 && (
                <p className="text-sm text-muted">
                  {tab === 'main'
                    ? t('Ingen hovedløft i denne perioden. Prøv et lengre tidsrom.', 'No main lifts in this period. Try a longer range.')
                    : t('Ingen øvelser i denne perioden.', 'No exercises in this period.')}
                </p>
              )}
              {tab === 'all' && groups.length > 1 && (
                <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
                  <Chip active={!group} onClick={() => setGroup(null)}>
                    {t('Alle', 'All')}
                  </Chip>
                  {groups.map((g) => (
                    <Chip key={g} active={group === g} onClick={() => setGroup(group === g ? null : g)}>
                      {g}
                    </Chip>
                  ))}
                </div>
              )}
              <ul className="bubble list-rise divide-y divide-rule">
                {rows.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      className="press-row flex w-full items-center gap-3 px-3.5 py-3 text-left"
                      onClick={() => navigate(`/exercise/${r.id}`)}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{exerciseName(r.exercise)}</span>
                        <span className="block text-sm text-pencil">
                          {plural(r.sessions, t('økt', 'workout'), t('økter', 'workouts'))} · {t('sist', 'last')} {dateShort(r.last)}
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="font-num block text-lg">{r.best.value}</span>
                        <span className="block text-[11px] text-pencil">{r.best.label}</span>
                      </span>
                      <Icon name="chevron" size={18} className="shrink-0 text-faint" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </Page>
  );
}

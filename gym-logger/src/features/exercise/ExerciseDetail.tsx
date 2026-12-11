import { Icon } from '../../components/Icon';
import { Demo3DBadge, hasDemo } from './demo3d';
import { StatCard } from '../../components/StatCard';
import { RangePicker, useRange } from '../../components/RangePicker';
import { inRange, rangeBounds, yearsWithData } from '../../lib/range';
import { perHand, perHandHint } from '../../lib/perHand';
import { DumbbellCheck } from '../level/DumbbellCheck';
import { halveSetWeights, restoreSetWeights, setIdsForExercise } from '../../db/repo';
import { askConfirm } from '../../components/confirm';
import { undoToast } from '../../components/toast';
import { LiftLevel } from '../level/LiftLevel';
import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router-dom';
import { CHART_FOCUS, useChartPick } from '../../components/charts';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { db } from '../../db/dexie';
import { EQUIPMENT_LABEL, MUSCLE_LABEL, type Exercise, type ExerciseKind } from '../../db/types';
import { Card, EmptyState, IconButton, Page, PRBadge, SectionTitle, SegmentThumb } from '../../components/ui';
import { toggleFavorite, useSetting } from '../../lib/settings';
import { usePRMap } from '../../lib/prs';
import { dateShort, duration, num, toDisplay, plural } from '../../lib/format';
import { PR_LABEL, estimate1RM } from '../../lib/calc';
import { formatSet } from '../../lib/kinds';
import { sessionsForExercise, type SessionPoint } from '../progress/data';
import { ExerciseNotes } from './ExerciseNotes';
import { OneRepMaxTable } from './OneRepMaxTable';
import { ExerciseGuide, ExerciseMeta } from './ExerciseGuide';
import { EditExerciseSheet } from './EditExerciseSheet';
import { exerciseName } from '../../lib/exerciseName';
import { t } from '../../i18n';

type Metric = keyof Pick<SessionPoint, 'heaviest' | 'e1rm' | 'volume' | 'maxReps' | 'totalReps' | 'distance'>;

/** Grafvalg per øvelsestype. `weightUnit` betyr at verdien er kg og skal vises i valgt enhet. */
const METRICS: Record<ExerciseKind, { key: Metric; label: string; suffix: 'weight' | 'reps' | 'sec' | 'min' | 'km' }[]> = {
  weight: [
    {
      key: 'e1rm',
      get label() {
        return t('Beregnet 1RM', 'Estimated 1RM');
      },
      suffix: 'weight',
    },
    {
      key: 'heaviest',
      get label() {
        return t('Tyngste set', 'Heaviest set');
      },
      suffix: 'weight',
    },
    {
      key: 'volume',
      get label() {
        return t('Volum', 'Volume');
      },
      suffix: 'weight',
    },
  ],
  bodyweight: [
    {
      key: 'maxReps',
      get label() {
        return t('Flest reps i ett set', 'Most reps in a set');
      },
      suffix: 'reps',
    },
    {
      key: 'totalReps',
      get label() {
        return t('Reps totalt', 'Total reps');
      },
      suffix: 'reps',
    },
  ],
  time: [
    {
      key: 'maxReps',
      get label() {
        return t('Lengste set', 'Longest set');
      },
      suffix: 'sec',
    },
    {
      key: 'totalReps',
      get label() {
        return t('Total tid', 'Total time');
      },
      suffix: 'sec',
    },
  ],
  cardio: [
    {
      key: 'distance',
      get label() {
        return t('Distanse', 'Distance');
      },
      suffix: 'km',
    },
    {
      key: 'totalReps',
      get label() {
        return t('Tid', 'Time');
      },
      suffix: 'min',
    },
  ],
  sport: [
    {
      key: 'totalReps',
      get label() {
        return t('Tid', 'Time');
      },
      suffix: 'min',
    },
  ],
};

type Tab = 'overview' | 'history' | 'guide';
const TABS: readonly Tab[] = ['overview', 'history', 'guide'];

/**
 * Øvelsessiden, ryddet etter mønsteret «ett tydelig tall, én enkel graf, piller under»:
 * Oversikt (graf, rekorder, nivå), Historikk (alle økter) og Slik gjør du (muskler, utstyr, guide, notater).
 * Sjeldnere brukte ting (prosent av 1RM) ligger bak en rad som kan åpnes.
 * The exercise page: Summary (chart, records, level), History (every workout) and How to.
 */
export function ExerciseDetail() {
  const { exerciseId = '' } = useParams();
  const navigate = useNavigate();
  const unit = useSetting('unit');
  const favorites = useSetting('favorites');
  const prMap = usePRMap();
  const [metricIdx, setMetricIdx] = useState(0);
  const [tab, setTab] = useState<Tab | null>(null);
  const [editing, setEditing] = useState(false);
  const data = useLiveQuery(async () => {
    const exercise = await db.exercises.get(exerciseId);
    const sets = await db.sets.where('exercise_id').equals(exerciseId).toArray();
    const workouts = await db.workouts.bulkGet([...new Set(sets.map((s) => s.workout_id))]);
    const wMap = new Map(workouts.filter((w) => !!w).map((w) => [w!.id, w!]));
    const names = new Map([...wMap.values()].map((w) => [w.id, w.name]));
    return { exercise, sessions: sessionsForExercise(sets, wMap), names };
  }, [exerciseId]);

  const kind: ExerciseKind = data?.exercise?.kind ?? 'weight';
  const metric = METRICS[kind][Math.min(metricIdx, METRICS[kind].length - 1)];
  const fmt = (v: number) =>
    metric.suffix === 'weight'
      ? `${num(toDisplay(v, unit))} ${unit}`
      : metric.suffix === 'sec'
        ? duration(v * 1000)
        : `${num(v, 1)} ${metric.suffix}`;
  const [range, setRange] = useRange();
  const periodSessions = useMemo(() => {
    const b = rangeBounds(range);
    return (data?.sessions ?? []).filter((p) => inRange(p.date, b));
  }, [data, range]);
  const years = useMemo(() => yearsWithData((data?.sessions ?? []).map((p) => p.date)), [data]);
  const chart = useMemo(
    () =>
      periodSessions.map((p) => ({
        date: dateShort(p.date),
        value: metric.suffix === 'weight' ? Math.round(toDisplay(p[metric.key], unit) * 10) / 10 : p[metric.key],
      })),
    [periodSessions, metric, unit],
  );
  // Trykk på et punkt i grafen: overskriften viser den økta. Tap a point: the headline shows that workout.
  const pickKey = `${JSON.stringify(range)}|${metric.key}`;
  const [pick, setPick] = useState<{ key: string; i: number } | null>(null);
  const picked = pick?.key === pickKey && pick.i < periodSessions.length ? pick.i : null;
  const chartPick = useChartPick({
    n: chart.length,
    selected: picked,
    onSelect: (i) => setPick(i === null ? null : { key: pickKey, i }),
    left: 36,
    right: 8,
    kind: 'point',
  });

  if (!data)
    return (
      <Page title="" back>
        {null}
      </Page>
    );
  const { exercise, sessions, names } = data;
  if (!exercise) {
    return (
      <Page title={t('Øvelse', 'Exercise')} back>
        <EmptyState icon="dumbbell" title={t('Fant ikke øvelsen', 'Exercise not found')} />
      </Page>
    );
  }
  const shownTab = tab ?? (sessions.length ? 'overview' : 'guide');
  const fav = favorites.includes(exercise.id);
  // Siste verdi i perioden og endringen fra første. Latest value in the range and the change since the first.
  const latest = periodSessions.at(-1)?.[metric.key];
  const first = periodSessions[0]?.[metric.key];
  const change = latest !== undefined && first !== undefined && periodSessions.length > 1 ? latest - first : null;
  const changeText =
    change === null || Math.abs(change) < 1e-9
      ? null
      : `${change > 0 ? '+' : '−'}${
          metric.suffix === 'weight'
            ? `${num(toDisplay(Math.abs(change), unit))} ${unit}`
            : metric.suffix === 'sec'
              ? duration(Math.abs(change) * 1000)
              : `${num(Math.abs(change), 1)} ${metric.suffix}`
        }`;

  return (
    <Page
      brand
      title={exerciseName(exercise)}
      back
      actions={
        <>
          <IconButton
            icon="star"
            filled={fav}
            className={fav ? 'text-warn' : ''}
            label={fav ? t('Fjern fra favoritter', 'Remove from favourites') : t('Legg til i favoritter', 'Add to favourites')}
            onClick={() => void toggleFavorite(exercise.id)}
          />
          {exercise.custom ? (
            <IconButton icon="edit" label={t('Rediger øvelse', 'Edit exercise')} onClick={() => setEditing(true)} />
          ) : null}
        </>
      }
    >
      {/* Én rolig linje i stedet for en vegg av merkelapper; alle detaljene ligger under «Slik gjør du». */}
      <p className="-mt-1 mb-3 text-[15px] text-pencil" data-exercise-subtitle>
        {MUSCLE_LABEL[exercise.muscle_group]} · {EQUIPMENT_LABEL[exercise.equipment]}
      </p>

      <div className="relative mb-4 grid grid-cols-3 gap-1 rounded-full bg-raised p-1" role="tablist">
        <SegmentThumb index={TABS.indexOf(shownTab)} count={3} gap={0.25} className="bg-surface shadow" />
        {TABS.map((tab_) => (
          <button
            key={tab_}
            type="button"
            role="tab"
            aria-selected={shownTab === tab_}
            onClick={() => setTab(tab_)}
            className={`relative z-10 min-h-10 rounded-full text-sm font-semibold transition-colors ${shownTab === tab_ ? 'text-ink' : 'text-muted'}`}
          >
            {tab_ === 'overview' ? t('Oversikt', 'Summary') : tab_ === 'history' ? t('Historikk', 'History') : t('Slik gjør du', 'How to')}
            {tab_ === 'guide' && hasDemo(exercise) && <Demo3DBadge className="ml-1 align-middle" />}
          </button>
        ))}
      </div>

      {shownTab === 'guide' ? (
        <>
          <div className="mb-5">
            <ExerciseMeta exercise={exercise} />
          </div>
          <ExerciseGuide exercise={exercise} />
          <ExerciseNotes exerciseId={exerciseId} />
        </>
      ) : sessions.length === 0 ? (
        <EmptyState
          icon="chart"
          title={t('Ingen fullførte sets', 'No completed sets')}
          text={t('Logg øvelsen i en økt for å se rekorder og grafer.', 'Log the exercise in a workout to see records and charts.')}
        />
      ) : shownTab === 'history' ? (
        <>
          {perHand(exercise) && <PerHandFix exercise={exercise} />}
          <ul className="flex flex-col gap-2" data-exercise-history>
            {[...sessions].reverse().map((p) => (
              <li key={p.workoutId}>
                <button type="button" className="press w-full text-left" onClick={() => navigate(`/history/${p.workoutId}`)}>
                  <Card className="p-3.5">
                    <div className="mb-1.5 flex items-baseline justify-between gap-2">
                      <span className="truncate font-semibold">{names.get(p.workoutId) || t('Økt', 'Workout')}</span>
                      <span className="shrink-0 text-sm text-pencil">{dateShort(p.date)}</span>
                    </div>
                    <ol className="flex flex-col gap-1">
                      {p.sets.map((s, i) => (
                        <li key={s.id} className="flex items-center gap-3">
                          <span className="font-num w-4 text-sm text-faint">{i + 1}</span>
                          <span className="font-num">{formatSet(s, kind, unit)}</span>
                          {prMap.get(s.id)?.map((k) => (
                            <PRBadge key={k} label={PR_LABEL[k]} />
                          ))}
                        </li>
                      ))}
                    </ol>
                  </Card>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <DumbbellCheck only={exercise.id} />
          <StatCard
            value={picked !== null ? fmt(periodSessions[picked][metric.key]) : latest !== undefined ? fmt(latest) : '–'}
            caption={
              picked !== null ? (
                dateShort(periodSessions[picked].date)
              ) : changeText ? (
                <span className={change! > 0 ? 'text-accent' : ''}>{changeText}</span>
              ) : undefined
            }
            right={<RangePicker value={range} onChange={setRange} years={years} />}
            pills={METRICS[kind].map((m, i) => ({ key: String(i), label: m.label }))}
            active={String(METRICS[kind].indexOf(metric))}
            onPick={(k) => setMetricIdx(Number(k))}
          >
            {chart.length < 2 ? (
              <p className="rounded-xl bg-surface p-6 text-center text-muted">
                {sessions.length >= 2
                  ? t(
                      'For få økter i denne perioden til en graf. Velg et lengre tidsrom.',
                      'Too few workouts in this period for a chart. Choose a longer range.',
                    )
                  : t(
                      'Grafen vises når du har logget øvelsen minst to ganger.',
                      'The chart appears once you have logged the exercise at least twice.',
                    )}
              </p>
            ) : (
              <div
                className={`h-52 ${CHART_FOCUS}`}
                role="img"
                aria-label={`${t('Graf', 'Chart')}: ${metric.label} ${t('over tid', 'over time')}`}
                data-line-trend
                data-picked={picked ?? undefined}
                {...chartPick}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chart} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                    <CartesianGrid stroke="var(--color-line)" vertical={false} />
                    <XAxis
                      dataKey="date"
                      stroke="var(--color-faint)"
                      tick={{ fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      minTickGap={24}
                    />
                    <YAxis
                      stroke="var(--color-faint)"
                      tick={{ fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={44}
                      domain={['auto', 'auto']}
                    />
                    <Tooltip content={() => null} cursor={{ stroke: 'var(--color-faint)', strokeDasharray: '3 3' }} />
                    <Line
                      type="monotone"
                      dataKey="value"
                      stroke="var(--color-accent)"
                      strokeWidth={2.5}
                      dot={(p: { cx?: number; cy?: number; index?: number }) =>
                        p.index === picked ? (
                          <circle
                            key="picked"
                            cx={p.cx}
                            cy={p.cy}
                            r={5.5}
                            fill="var(--color-accent)"
                            stroke="var(--color-bg)"
                            strokeWidth={2}
                            data-picked=""
                          />
                        ) : chart.length > 24 ? (
                          <g key={p.index} />
                        ) : (
                          <circle key={p.index} cx={p.cx} cy={p.cy} r={2.5} fill="var(--color-accent)" />
                        )
                      }
                      activeDot={{ r: 5, fill: 'var(--color-accent)' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </StatCard>

          <SectionTitle>{t('Rekorder', 'Personal records')}</SectionTitle>
          <Records kind={kind} sessions={sessions} unit={unit} />
          <LiftLevel exerciseId={exercise.id} />

          {kind === 'weight' && (
            <details className="group mt-4 rounded-2xl bg-surface" data-one-rm>
              <summary className="press flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="flex-1">
                  <span className="block font-medium">{t('Prosent av 1RM', 'Percent of 1RM')}</span>
                  <span className="block text-sm text-pencil">{t('Vekter for 70–95 %', 'Weights for 70–95%')}</span>
                </span>
                <Icon name="chevron" size={18} className="text-faint transition-transform group-open:rotate-90" />
              </summary>
              <div className="px-3 pb-3">
                <OneRepMaxTable oneRm={Math.max(...sessions.map((s) => s.e1rm))} equipment={exercise.equipment} bare />
              </div>
            </details>
          )}
        </>
      )}

      {editing && <EditExerciseSheet exercise={exercise} onClose={() => setEditing(false)} onDeleted={() => navigate(-1)} />}
    </Page>
  );
}

/** «Logget feil? Del alle på to» for manualøvelser, ved siden av settene det gjelder. Shown on History, next to the sets. */
function PerHandFix({ exercise }: { exercise: Exercise }) {
  return (
    <div className="mb-3 flex items-start gap-2.5 rounded-xl bg-raised px-3 py-2.5 text-[13px] text-muted" data-per-hand-history>
      <Icon name="info" size={15} className="mt-0.5 shrink-0 text-faint" />
      <span className="flex-1">
        {perHandHint(perHand(exercise)!)}{' '}
        <button
          type="button"
          className="font-semibold text-accent"
          onClick={async () => {
            const ok = await askConfirm(
              t(
                'Alle vektene du har logget på denne øvelsen deles på to. Bruk dette hvis du har skrevet inn begge manualene til sammen. Styrkenivå og rekorder regnes ut på nytt.',
                'All weights you have logged for this exercise are halved. Use this if you entered both dumbbells together. Strength level and records are recalculated.',
              ),
              { confirmLabel: t('Del på to', 'Halve'), title: t('Logget feil?', 'Logged wrong?'), danger: false },
            );
            if (!ok) return;
            const prev = await halveSetWeights(await setIdsForExercise(exercise.id));
            undoToast(
              t(`Vektene er delt på to (${plural(prev.length, 'sett', 'sett')})`, `Weights halved (${plural(prev.length, 'set', 'sets')})`),
              () => restoreSetWeights(prev),
            );
          }}
        >
          {t('Logget feil? Del alle på to', 'Logged wrong? Halve all')}
        </button>
      </span>
    </div>
  );
}

function Records({ kind, sessions, unit }: { kind: ExerciseKind; sessions: SessionPoint[]; unit: 'kg' | 'lbs' }) {
  const all = sessions.flatMap((s) => s.sets);
  const max = <K extends keyof SessionPoint>(k: K) => sessions.reduce((b, s) => ((s[k] as number) > (b[k] as number) ? s : b));
  let tiles: { label: string; value: string; sub: string }[];
  if (kind === 'weight') {
    const bestWeight = all.reduce((b, s) => (s.weight > b.weight || (s.weight === b.weight && s.reps > b.reps) ? s : b));
    const best1 = all.reduce((b, s) => (estimate1RM(s.weight, s.reps) > estimate1RM(b.weight, b.reps) ? s : b));
    const bestVol = max('volume');
    tiles = [
      {
        label: t('Tyngste vekt', 'Heaviest weight'),
        value: `${num(toDisplay(bestWeight.weight, unit))} ${unit}`,
        sub: `× ${bestWeight.reps}`,
      },
      {
        label: t('Beste 1RM (beregnet)', 'Best 1RM (estimated)'),
        value: `${num(toDisplay(estimate1RM(best1.weight, best1.reps), unit), 0)} ${unit}`,
        sub: `${num(toDisplay(best1.weight, unit))} × ${best1.reps}`,
      },
      {
        label: t('Mest volum', 'Most volume'),
        value: `${num(toDisplay(bestVol.volume, unit), 0)} ${unit}`,
        sub: dateShort(bestVol.date),
      },
    ];
  } else if (kind === 'bodyweight') {
    const best = max('maxReps');
    const tot = max('totalReps');
    tiles = [
      { label: t('Flest reps', 'Most reps'), value: String(best.maxReps), sub: dateShort(best.date) },
      { label: t('Mest i én økt', 'Most in a workout'), value: String(tot.totalReps), sub: dateShort(tot.date) },
      { label: t('Økter', 'Workouts'), value: String(sessions.length), sub: t('totalt', 'total') },
    ];
  } else if (kind === 'time') {
    const best = max('maxReps');
    const tot = max('totalReps');
    tiles = [
      { label: t('Lengste', 'Longest'), value: duration(best.maxReps * 1000), sub: dateShort(best.date) },
      { label: t('Mest i én økt', 'Most in a workout'), value: duration(tot.totalReps * 1000), sub: dateShort(tot.date) },
      { label: t('Økter', 'Workouts'), value: String(sessions.length), sub: t('totalt', 'total') },
    ];
  } else {
    const far = max('distance');
    const long = max('totalReps');
    tiles = [
      { label: t('Lengst', 'Furthest'), value: `${num(far.distance, 1)} km`, sub: '' },
      { label: t('Lengste økt', 'Longest workout'), value: `${long.totalReps} min`, sub: '' },
      { label: t('Økter', 'Workouts'), value: String(sessions.length), sub: t('totalt', 'total') },
    ];
  }
  return (
    <ul className="bubble divide-y divide-rule" data-records>
      {tiles.map((x) => (
        <li key={x.label} className="flex items-center gap-3 px-3.5 py-3">
          <Icon name="trophy" size={16} className="shrink-0 text-mark" />
          <span className="flex-1">{x.label}</span>
          <span className="font-num text-right">
            <span className="font-semibold">{x.value}</span>
            {x.sub && <span className="ml-1.5 text-sm text-pencil">{x.sub}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

export type { Exercise };

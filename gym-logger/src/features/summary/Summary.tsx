import { CountUp } from '../../components/CountUp';
import { Logo } from '../../components/Logo';
import { Stamp } from '../../components/Stamp';
import { Suspense, lazy, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { db } from '../../db/dexie';
import { renameWorkout, setsForWorkout, workoutExercises } from '../../db/repo';
import { Button, Card, PRBadge, SectionTitle, Sheet, inputClass } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useExerciseMap } from '../workout/ExercisePicker';
import { usePRMap } from '../../lib/prs';
import { useSetting } from '../../lib/settings';
import { PR_LABEL, volume } from '../../lib/calc';
import { durationShort, num, toDisplay } from '../../lib/format';
import { formatSetShort, kindOf } from '../../lib/kinds';
import { exerciseName } from '../../lib/exerciseName';
import { MUSCLE_LABEL, type MuscleGroup } from '../../db/types';
import { t } from '../../i18n';
import { ShareToFollowers } from '../social/ShareToFollowers';
import { WorkoutCover } from '../photo/WorkoutCover';

const ShareSheet = lazy(() => import('../share/ShareSheet'));

const prText = (n: number) => t(`${n} ny${n === 1 ? '' : 'e'} rekord${n === 1 ? '' : 'er'}`, `${n} new record${n === 1 ? '' : 's'}`);

/** Oppsummering rett etter en økt: tall, rekorder og sammenligning med forrige gang. */
export function Summary() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const unit = useSetting('unit');
  const exMap = useExerciseMap();
  const prMap = usePRMap();
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState('');

  const data = useLiveQuery(async () => {
    const workout = await db.workouts.get(id);
    if (!workout) return null;
    const sets = (await setsForWorkout(id)).filter((s) => s.completed_at);
    const wes = await workoutExercises(id);
    // Forrige økt av samme rutine (eller med samme navn) til sammenligning.
    const earlier = (await db.workouts.toArray())
      .filter((w) => !w.deleted && w.ended_at && w.id !== id && w.started_at < workout.started_at)
      .filter((w) => (workout.routine_id ? w.routine_id === workout.routine_id : w.name === workout.name))
      .sort((a, b) => (a.started_at < b.started_at ? 1 : -1))[0];
    const prevVolume = earlier ? volume((await setsForWorkout(earlier.id)).filter((s) => s.completed_at)) : null;
    return { workout, sets, wes, prevVolume };
  }, [id]);

  const prSets = useMemo(() => (data?.sets ?? []).filter((s) => prMap.has(s.id)), [data, prMap]);

  if (data === undefined) return null;
  if (data === null) return <Navigate to="/" replace />;
  const { workout, sets, wes, prevVolume } = data;
  const vol = volume(sets);
  const diff = prevVolume ? ((vol - prevVolume) / prevVolume) * 100 : null;
  const groups = [...new Set(wes.map((we) => exMap.get(we.exercise_id)?.muscle_group).filter(Boolean))] as string[];
  const minutes = workout.ended_at ? new Date(workout.ended_at).getTime() - new Date(workout.started_at).getTime() : 0;

  const share = async () => {
    const lines = [
      `${workout.name} – ${durationShort(minutes)}, ${num(toDisplay(vol, unit), 0)} ${unit} ${t('totalt', 'total')}`,
      ...wes.map((we) => {
        const ex = sets.filter((s) => s.workout_exercise_id === we.id);
        return `${exerciseName(exMap.get(we.exercise_id))}: ${ex.map((s) => formatSetShort(s, kindOf(s.exercise_id), unit)).join(', ')}`;
      }),
      prSets.length ? `🏆 ${prText(prSets.length)}` : '',
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="pt-safe mx-auto w-full max-w-xl px-4 pb-44">
      <section className="flex items-start gap-3 pt-10 pb-6">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-muted">{t('Økt fullført', 'Workout complete')}</p>
          <button
            type="button"
            onClick={() => {
              setTitle(workout.name);
              setRenaming(true);
            }}
            className="mt-2 flex items-center gap-2 text-left"
            aria-label={`${t('Endre tittel', 'Change title')}: ${workout.name}`}
          >
            <h1 className="text-3xl font-bold tracking-tight">{workout.name}</h1>
            <Icon name="edit" size={18} className="text-faint" />
          </button>
          {prSets.length > 0 && <p className="mt-1 text-mark-strong">{prText(prSets.length)}</p>}
        </div>
        {/* Stempelet i loggboka. The logbook stamp. */}
        <Stamp date={workout.started_at} prs={prSets.length} />
      </section>

      <div className="grid grid-cols-3 divide-x divide-line border-y border-line">
        {(
          [
            [t('Varighet', 'Duration'), durationShort(minutes)],
            [t('Sett', 'Sets'), <CountUp key="sets" value={sets.length} format={(n) => String(Math.round(n))} />],
            [`${t('Volum', 'Volume')} (${unit})`, <CountUp key="vol" value={toDisplay(vol, unit)} format={(n) => num(n, 0)} />],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="px-2 py-3 first:pl-0">
            <div className="font-num text-2xl">{value}</div>
            <div className="text-[13px] text-muted">{label}</div>
          </div>
        ))}
      </div>
      {diff !== null && (
        <p className={`mt-2 text-sm ${diff >= 0 ? 'text-ink' : 'text-pencil'}`}>
          {diff >= 0 ? '▲' : '▼'} {num(Math.abs(diff), 0)} % {t('volum mot forrige gang', 'volume vs. last time')}
        </p>
      )}
      <WorkoutCover workoutId={workout.id} className="mt-4" />
      <ShareToFollowers workoutId={workout.id} />

      {prSets.length > 0 && (
        <>
          <SectionTitle>{t('Rekorder', 'Records')}</SectionTitle>
          <Card className="divide-y divide-line">
            {prSets.map((s, row) => (
              <div key={s.id} className="flex items-center gap-3 p-4">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{exerciseName(exMap.get(s.exercise_id))}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {/* Merkene kommer inn etter hverandre, nedover lista (maks ~1 s totalt). Badges arrive one after another. */}
                    {prMap.get(s.id)!.map((k, i) => (
                      <PRBadge key={k} label={PR_LABEL[k]} fresh delay={Math.min(300 + row * 120 + i * 80, 1100)} />
                    ))}
                  </span>
                </span>
                <span className="font-num text-xl font-bold">{formatSetShort(s, kindOf(s.exercise_id), unit)}</span>
              </div>
            ))}
          </Card>
        </>
      )}

      {groups.length > 0 && (
        <>
          <SectionTitle>{t('Trent i dag', 'Trained today')}</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {groups.map((g) => (
              <span key={g} className="rounded-full bg-raised px-3 py-1.5 text-sm">
                {MUSCLE_LABEL[g as MuscleGroup]}
              </span>
            ))}
          </div>
        </>
      )}

      <div className="mt-8 flex flex-col gap-2">
        <Button full className="min-h-14 text-lg" onClick={() => navigate('/', { replace: true })}>
          {t('Ferdig', 'Done')}
        </Button>
        <Button full variant="secondary" icon="share" onClick={() => setSharing(true)}>
          {t('Del økta', 'Share workout')}
        </Button>
        <Button full variant="ghost" onClick={() => void share()}>
          {copied ? t('Kopiert', 'Copied') : t('Kopier som tekst', 'Copy as text')}
        </Button>
        <Button full variant="ghost" onClick={() => navigate(`/history/${id}`)}>
          {t('Se detaljer', 'See details')}
        </Button>
      </div>
      <div className="mt-10 flex justify-center">
        <Logo size={18} className="text-sm text-faint" />
      </div>
      <Sheet open={renaming} onClose={() => setRenaming(false)} title={t('Tittel på økta', 'Workout title')}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (title.trim()) await renameWorkout(id, title.trim());
            setRenaming(false);
          }}
        >
          <input
            id="summary-title"
            className={inputClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            autoFocus
          />
          <Button full type="submit" className="mt-4">
            {t('Lagre', 'Save')}
          </Button>
        </form>
      </Sheet>
      {sharing && (
        <Suspense fallback={null}>
          <ShareSheet workoutId={id} onClose={() => setSharing(false)} />
        </Suspense>
      )}
    </div>
  );
}

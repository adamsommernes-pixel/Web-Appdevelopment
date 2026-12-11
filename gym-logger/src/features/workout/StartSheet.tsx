import { useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/dexie';
import { getActiveWorkout, nextRoutine, repeatWorkout, routineItems, sortedRoutines, startWorkout } from '../../db/repo';
import { Button, Card, Sheet, inputClass } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useExerciseMap } from './ExercisePicker';
import { exerciseName } from '../../lib/exerciseName';
import { dateShort, fromDateTimeInputs, toDateInput } from '../../lib/format';
import { buzz } from '../../lib/haptics';
import { useSetting } from '../../lib/settings';
import type { Routine, RoutineExercise, Workout } from '../../db/types';
import { t } from '../../i18n';

let open = false;
const listeners = new Set<() => void>();
const set = (v: boolean) => {
  open = v;
  listeners.forEach((l) => l());
};
export const openStartSheet = () => set(true);

interface StartData {
  routines: { r: Routine; items: RoutineExercise[] }[];
  last: Workout | undefined;
  next: Routine | undefined | null;
}

/** Ark for å starte en økt: tom, fra rutine eller gjenta forrige. */
export function StartSheet() {
  const isOpen = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
  );
  const calories = useSetting('calories');
  const navigate = useNavigate();
  const exMap = useExerciseMap();
  const data: StartData | undefined = useLiveQuery(async () => {
    const routines = await sortedRoutines();
    const withItems = await Promise.all(routines.map(async (r) => ({ r, items: await routineItems(r.id) })));
    const last = (await db.workouts.orderBy('started_at').reverse().toArray()).find((w) => !w.deleted && w.ended_at);
    return { routines: withItems, last, next: await nextRoutine() };
  }, []);

  const go = async (fn: () => Promise<string>) => {
    set(false);
    if (!(await getActiveWorkout())) void buzz(15);
    await fn();
    navigate('/workout');
  };

  return (
    <Sheet open={isOpen} onClose={() => set(false)} title={t('Start', 'Start')}>
      {/* Start: økt, eller kalorier (åpner kaloridagboka) for dem som har slått det på. */}
      {calories === true && (
        <div className="mb-4 grid grid-cols-2 rounded-full bg-raised p-1" data-start-choice>
          <span
            className="flex min-h-10 items-center justify-center gap-2 rounded-full bg-segment font-semibold text-ink shadow-sm"
            aria-current="true"
          >
            <Icon name="dumbbell" size={18} />
            {t('Økt', 'Workout')}
          </span>
          <button
            type="button"
            onClick={() => {
              set(false);
              navigate('/food');
            }}
            className="flex min-h-10 items-center justify-center gap-2 rounded-full font-semibold text-muted active:bg-raised"
          >
            <Icon name="flame" size={18} />
            {t('Kalorier', 'Calories')}
          </button>
        </div>
      )}
      <WorkoutTab data={data} exMap={exMap} go={go} close={() => set(false)} />
    </Sheet>
  );
}

function WorkoutTab({
  data,
  exMap,
  go,
  close,
}: {
  data: StartData | undefined;
  exMap: ReturnType<typeof useExerciseMap>;
  go: (fn: () => Promise<string>) => Promise<void>;
  close: () => void;
}) {
  const navigate = useNavigate();
  return (
    <>
      {/* Det raskeste først: tom økt og forrige økt som to store fliser, så rutinene. Quickest first: two tiles. */}
      <div className={`mb-5 grid gap-2 ${data?.last ? 'grid-cols-2' : 'grid-cols-1'}`} data-start-quick>
        <button
          type="button"
          onClick={() => void go(() => startWorkout())}
          className="glass-tint press flex min-h-[5.5rem] flex-col items-start justify-between rounded-[1.25rem] p-3.5 text-left font-semibold"
        >
          <Icon name="plus" size={24} strokeWidth={2.6} />
          <span className="text-[17px]">{t('Tom økt', 'Empty workout')}</span>
        </button>
        {data?.last && (
          <button
            type="button"
            onClick={() => void go(() => repeatWorkout(data.last!.id))}
            className="press flex min-h-[5.5rem] min-w-0 flex-col items-start justify-between rounded-[1.25rem] bg-raised p-3.5 text-left"
          >
            <Icon name="repeat" className="text-accent" />
            <span className="w-full min-w-0">
              <span className="block font-semibold">{t('Gjenta forrige', 'Repeat last')}</span>
              <span className="block truncate text-[13px] text-muted">
                {data.last.name} · {dateShort(data.last.started_at)}
              </span>
            </span>
          </button>
        )}
      </div>
      {data && data.routines.length > 0 && (
        <>
          <h3 className="mb-2 text-sm font-semibold text-muted">{t('Dine rutiner', 'Your routines')}</h3>
          <ul className="mb-5 flex flex-col gap-2">
            {data.routines.map(({ r, items }) => (
              <li key={r.id}>
                <button type="button" className="w-full text-left" onClick={() => void go(() => startWorkout({ routineId: r.id }))}>
                  <Card className={`flex items-center gap-3 p-4 ${data.next?.id === r.id ? 'border-accent/60' : ''}`}>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="font-semibold">{r.name}</span>
                        {data.next?.id === r.id && (
                          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-strong">
                            {t('Neste', 'Next')}
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 line-clamp-1 block text-sm text-muted">
                        {items.map((i) => exerciseName(exMap.get(i.exercise_id))).join(', ')}
                      </span>
                    </span>
                    <Icon name="play" className="text-accent" />
                  </Card>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <RepeatEarlier skip={data?.last?.id} onPick={(id) => void go(() => repeatWorkout(id))} />
      <PastWorkout onStart={(startedAt) => void go(() => startWorkout({ startedAt }))} />
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          className="py-3 text-center font-medium text-accent"
          onClick={() => {
            close();
            navigate('/routines');
          }}
        >
          {t('Administrer rutiner', 'Manage routines')}
        </button>
        <button
          type="button"
          className="py-3 text-center font-medium text-accent"
          onClick={() => {
            close();
            navigate('/programs');
          }}
        >
          {t('Finn et program', 'Find a program')}
        </button>
      </div>
    </>
  );
}

/** Glemte du telefonen? Registrer en økt i ettertid med dato og klokkeslett. */
function PastWorkout({ onStart }: { onStart: (startedAt: string) => void }) {
  const [open, setOpen] = useState(false);
  const yesterday = new Date(Date.now() - 86_400_000);
  const [date, setDate] = useState(toDateInput(yesterday));
  const [time, setTime] = useState('18:00');
  const startedAt = fromDateTimeInputs(date, time);
  const inFuture = new Date(startedAt).getTime() > Date.now();

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="card mt-4 flex min-h-14 w-full items-center gap-3 px-4 text-left active:bg-raised"
      >
        <Icon name="calendar" className="text-accent" />
        <span className="flex-1">
          <span className="block font-semibold">{t('Logg tidligere økt', 'Log a past workout')}</span>
          <span className="block text-sm text-muted">
            {t('Glemte du å logge? Legg den inn i ettertid.', 'Forgot to log? Add it afterwards.')}
          </span>
        </span>
      </button>
    );
  }
  return (
    <Card className="mt-4 flex flex-col gap-3 p-3.5">
      <h3 className="font-semibold">{t('Logg tidligere økt', 'Log a past workout')}</h3>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-muted">{t('Dato', 'Date')}</span>
          <input
            id="past-date"
            type="date"
            className={inputClass}
            value={date}
            max={toDateInput(new Date())}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-muted">{t('Startet', 'Started')}</span>
          <input id="past-time" type="time" className={inputClass} value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
      </div>
      {inFuture && <p className="text-sm text-warn">{t('Tidspunktet er fram i tid.', 'That time is in the future.')}</p>}
      <Button full disabled={!date || inFuture} onClick={() => onStart(startedAt)}>
        {t('Start registrering', 'Start logging')}
      </Button>
      <p className="text-[13px] text-faint">
        {t(
          'Du logger øvelser og sets som vanlig, og setter varigheten når du lagrer.',
          'Log exercises and sets as usual, and set the duration when you save.',
        )}
      </p>
    </Card>
  );
}

/** Gjenta en eldre økt enn den forrige: en liste over ferdige økter, nyeste først, med søk. */
function RepeatEarlier({ skip, onPick }: { skip?: string; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const list = useLiveQuery(
    async () => {
      if (!open) return [];
      const ws = (await db.workouts.orderBy('started_at').reverse().toArray()).filter((w) => !w.deleted && w.ended_at && w.id !== skip);
      const recent = ws.slice(0, 60);
      return Promise.all(
        recent.map(async (w) => ({
          w,
          count: (await db.workout_exercises.where('workout_id').equals(w.id).toArray()).filter((x) => !x.deleted).length,
        })),
      );
    },
    [open, skip],
    [],
  );
  const needle = q.trim().toLowerCase();
  const shown = needle ? list.filter(({ w }) => w.name.toLowerCase().includes(needle)) : list.slice(0, 12);
  return (
    <div className="mt-2" data-repeat-earlier>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="card flex min-h-14 w-full items-center gap-3 px-4 text-left active:bg-raised"
      >
        <Icon name="history" className="text-accent" />
        <span className="flex-1">
          <span className="block font-semibold">{t('Gjenta en tidligere økt', 'Repeat an earlier workout')}</span>
          <span className="block text-sm text-muted">{t('Velg blant øktene dine', 'Pick from your workouts')}</span>
        </span>
        <Icon name="chevron" size={18} className={`text-faint transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && (
        <div className="mt-2">
          {list.length > 8 && (
            <input
              type="search"
              className={inputClass}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('Søk etter navn', 'Search by name')}
              aria-label={t('Søk i tidligere økter', 'Search earlier workouts')}
            />
          )}
          <ul className="mt-1">
            {shown.map(({ w, count }) => (
              <li key={w.id} className="border-b border-line/60">
                <button
                  type="button"
                  onClick={() => onPick(w.id)}
                  className="flex min-h-12 w-full items-center gap-3 py-2 text-left active:bg-raised"
                  aria-label={`${t('Gjenta', 'Repeat')}: ${w.name}, ${dateShort(w.started_at)}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{w.name}</span>
                    <span className="block text-[13px] text-pencil">
                      {dateShort(w.started_at)} · {count} {count === 1 ? t('øvelse', 'exercise') : t('øvelser', 'exercises')}
                    </span>
                  </span>
                  <Icon name="repeat" size={18} className="shrink-0 text-muted" />
                </button>
              </li>
            ))}
            {shown.length === 0 && (
              <li className="py-3 text-sm text-muted">
                {list.length ? t('Ingen treff.', 'No matches.') : t('Ingen andre økter ennå.', 'No other workouts yet.')}
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

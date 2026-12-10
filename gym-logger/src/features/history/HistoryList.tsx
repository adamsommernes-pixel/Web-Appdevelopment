import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../../db/dexie';
import type { Workout, WorkoutSet } from '../../db/types';
import { Chip, EmptyState, Page } from '../../components/ui';
import { Calendar, dayKey } from '../../components/Calendar';
import { Icon } from '../../components/Icon';
import { useExerciseMap } from '../workout/ExercisePicker';
import { searchNames } from '../../lib/exerciseName';
import { matchesAnyName, matchesSearch } from '../../lib/search';
import { useSetting } from '../../lib/settings';
import { usePRMap } from '../../lib/prs';
import { dateLong, dayTile, durationShort, monthYear, num, plural, toDisplay } from '../../lib/format';
import { volume } from '../../lib/calc';
import { t } from '../../i18n';
import { ProgressTabs } from '../progress/ProgressTabs';

export function HistoryList() {
  const navigate = useNavigate();
  const unit = useSetting('unit');
  const prMap = usePRMap();
  const exMap = useExerciseMap();
  // «?vis=kalender» (fra Profil) åpner kalenderen direkte. Opens straight to the calendar.
  const [params] = useSearchParams();
  const [view, setView] = useState<'list' | 'calendar'>(params.get('vis') === 'kalender' ? 'calendar' : 'list');
  const [day, setDay] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const data = useLiveQuery(async () => {
    const workouts = (await db.workouts.orderBy('started_at').reverse().toArray()).filter((w) => !w.deleted && w.ended_at);
    const sets = (await db.sets.toArray()).filter((s) => !s.deleted && s.completed_at);
    const byWorkout = new Map<string, WorkoutSet[]>();
    for (const s of sets) {
      const list = byWorkout.get(s.workout_id) ?? [];
      list.push(s);
      byWorkout.set(s.workout_id, list);
    }
    return { workouts, byWorkout };
  }, []);

  if (!data) return <Page title={t('Historikk', 'History')}>{null}</Page>;
  const { workouts, byWorkout } = data;

  // Grupper på måned (eller bare valgt dag i kalendervisning).
  // Søk: på navnet på økta, notater og alle øvelsene i den (norsk og engelsk navn).
  const matches = (w: Workout) => {
    if (!query.trim()) return true;
    if (matchesSearch(w.name, query) || matchesSearch(w.notes ?? '', query)) return true;
    const ids = new Set((byWorkout.get(w.id) ?? []).map((s) => s.exercise_id));
    return [...ids].some((id) => {
      const ex = exMap.get(id);
      return !!ex && matchesAnyName(searchNames(ex), query);
    });
  };
  const shown = view === 'calendar' ? workouts.filter((w) => day && dayKey(w.started_at) === day) : workouts.filter(matches);
  const groups: { month: string; items: Workout[] }[] = [];
  for (const w of shown) {
    const m = monthYear(w.started_at);
    if (groups[groups.length - 1]?.month !== m) groups.push({ month: m, items: [] });
    groups[groups.length - 1].items.push(w);
  }

  return (
    <Page
      title={t('Historikk', 'History')}
      actions={
        <div className="flex gap-1.5 pr-2">
          <Chip active={view === 'list'} onClick={() => setView('list')}>
            {t('Liste', 'List')}
          </Chip>
          <Chip active={view === 'calendar'} onClick={() => setView('calendar')}>
            {t('Kalender', 'Calendar')}
          </Chip>
        </div>
      }
    >
      <ProgressTabs />
      {view === 'calendar' && workouts.length > 0 && (
        <div className="mb-4">
          <Calendar marked={new Set(workouts.map((w) => dayKey(w.started_at)))} selected={day} onSelect={setDay} />
          {!day && (
            <p className="mt-3 text-center text-sm text-muted">
              {t('Trykk på en markert dag for å se økta.', 'Tap a highlighted day to see the workout.')}
            </p>
          )}
        </div>
      )}
      {view === 'list' && workouts.length > 0 && (
        <label className="mb-3 flex items-center gap-2 rounded-xl bg-raised px-3">
          <Icon name="search" size={18} className="shrink-0 text-faint" />
          <input
            type="search"
            className="min-h-11 flex-1 bg-transparent outline-none placeholder:text-faint"
            placeholder={t('Søk på økt eller øvelse', 'Search workout or exercise')}
            aria-label={t('Søk i historikken', 'Search history')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      )}
      {view === 'list' && query.trim() && shown.length === 0 && (
        <p className="text-sm text-muted">{t('Ingen økter passer søket.', 'No workouts match your search.')}</p>
      )}
      {workouts.length === 0 ? (
        <EmptyState
          icon="history"
          title={t('Ingen økter ennå', 'No workouts yet')}
          text={t('Ferdige økter dukker opp her.', 'Finished workouts show up here.')}
        />
      ) : (
        groups.map((g) => (
          <section key={g.month}>
            {/* Måneden med antall økter og tid til høyre. The month with its workout count and time on the right. */}
            <div className="mt-6 mb-2.5 flex items-baseline justify-between gap-3 px-1">
              <h2 className="text-xl font-bold text-ink">{g.month}</h2>
              <span className="tabular shrink-0 text-sm text-pencil" data-month-summary>
                {plural(g.items.length, t('økt', 'workout'), t('økter', 'workouts'))} ·{' '}
                {durationShort(g.items.reduce((ms, w) => ms + (new Date(w.ended_at!).getTime() - new Date(w.started_at).getTime()), 0))}
              </span>
            </div>
            {/* Hver måned som en gruppert boks; radene glir inn og gir respons ved trykk. Each month as a grouped box. */}
            <ul className="bubble list-rise divide-y divide-rule">
              {g.items.map((w) => {
                const sets = byWorkout.get(w.id) ?? [];
                const exerciseIds = [
                  ...new Set([...sets].sort((a, b) => (a.completed_at! < b.completed_at! ? -1 : 1)).map((s) => s.exercise_id)),
                ];
                const exercises = exerciseIds.length;
                const prs = sets.filter((s) => prMap.has(s.id)).length;
                const tile = dayTile(w.started_at);
                return (
                  <li key={w.id}>
                    <button
                      type="button"
                      className="press-row flex w-full items-center gap-3 px-3.5 py-3 text-left"
                      onClick={() => navigate(`/history/${w.id}`)}
                    >
                      {/* Kalenderlapp med ukedag og dato. A calendar tile with weekday and day. */}
                      <span
                        className="grid size-11 shrink-0 place-content-center rounded-xl bg-raised text-center text-ink"
                        aria-hidden="true"
                      >
                        <span className="text-[10px] leading-none font-semibold uppercase opacity-70">{tile.weekday}</span>
                        <span className="font-num text-lg leading-tight">{tile.day}</span>
                      </span>
                      {/* Én post i dagboka: navn og én linje tall. One diary entry. */}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate font-medium">{w.name}</span>
                          {prs > 0 && (
                            <span className="shrink-0 rounded-full bg-mark-soft px-2 py-0.5 text-xs font-semibold text-mark-strong">
                              {prs} PR
                            </span>
                          )}
                        </span>
                        <span className="sr-only">{dateLong(w.started_at)}</span>
                        <span className="tabular block truncate text-sm text-pencil">
                          {durationShort(new Date(w.ended_at!).getTime() - new Date(w.started_at).getTime())} ·{' '}
                          {plural(exercises, t('øvelse', 'exercise'), t('øvelser', 'exercises'))} · {num(toDisplay(volume(sets), unit), 0)}{' '}
                          {unit}
                        </span>
                      </span>
                      <Icon name="chevron" size={18} className="shrink-0 text-faint" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </Page>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSearchParams } from 'react-router-dom';
import { MEALS, deleteFood, foodForDay, restore, totals } from '../../db/repo';
import type { FoodEntry, Meal } from '../../db/types';
import { Button, IconButton, Page, Sheet } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { undoToast } from '../../components/toast';
import { dateLong, num, toDateInput } from '../../lib/format';
import { t } from '../../i18n';
import { DaySummary } from './DaySummary';
import { GoalSheet } from './GoalSheet';
import { useFoodGoal } from './goal';
import { FoodForm, mealName } from './FoodForm';

/** Åpne måltider huskes mens appen er åpen. Open meals are remembered while the app is open. */
let openMeals: string[] = [];

/** «2026-11-30» ± dager, i lokal tid. */
export function shiftDay(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return toDateInput(new Date(y, m - 1, d + days));
}

/**
 * Kaloridagboka: én dag om gangen, med summen mot målet og matvarene gruppert etter måltid.
 * The calorie diary: one day at a time, totals against the goal and foods grouped by meal.
 */
export function FoodPage() {
  const today = toDateInput(new Date());
  const [params, setParams] = useSearchParams();
  const date = params.get('d') ?? today;
  const setDate = (d: string) => setParams(d === today ? {} : { d }, { replace: true });
  const goal = useFoodGoal();
  const entries = useLiveQuery(() => foodForDay(date), [date], []);
  // false = lukket; true = valgt måltid etter tid; ellers måltidet fra «Legg til i …». Closed, by time, or a given meal.
  const [adding, setAdding] = useState<boolean | Meal>(false);
  // Åpne måltider (alle lukket til du trykker). Open meals; all closed until tapped.
  const [open, setOpenState] = useState<string[]>(openMeals);
  const setOpen = (next: (cur: string[]) => string[]) =>
    setOpenState((cur) => {
      openMeals = next(cur);
      return openMeals;
    });
  // Måltidet du nettopp la til i, åpnes av seg selv. The meal you just added to opens by itself.
  const counts = useRef<Record<string, number> | null>(null);
  useEffect(() => {
    const now = Object.fromEntries(MEALS.map((m) => [m, entries.filter((e) => e.meal === m).length]));
    const before = counts.current;
    counts.current = now;
    if (!before) return;
    const grew = MEALS.filter((m) => now[m] > before[m]);
    if (grew.length) setOpen((cur) => [...new Set([...cur, ...grew])]);
  }, [entries]);
  useEffect(() => {
    counts.current = null; // ny dag: ikke åpne noe bare fordi lista byttet. A new day doesn't count as adding.
  }, [date]);
  const [editing, setEditing] = useState<FoodEntry | null>(null);
  // ?setup=1 (etter «Ja» til kalorier) åpner målet med en gang. Opens the goal sheet right after opting in.
  const [goalOpen, setGoalOpen] = useState(params.get('setup') === '1');
  const sum = totals(entries);
  const label =
    date === today ? t('I dag', 'Today') : date === shiftDay(today, -1) ? t('I går', 'Yesterday') : dateLong(`${date}T12:00:00`);

  const remove = async (f: FoodEntry) => {
    setEditing(null);
    const removed = await deleteFood(f.id);
    undoToast(t(`${f.name} er slettet`, `${f.name} deleted`), () => restore(removed));
  };

  return (
    <Page
      title={t('Kalorier', 'Calories')}
      back
      actions={<IconButton icon="target" label={t('Mål for kalorier', 'Calorie goal')} onClick={() => setGoalOpen(true)} />}
    >
      <div className="mb-3 flex items-center justify-between">
        <IconButton icon="back" label={t('Forrige dag', 'Previous day')} onClick={() => setDate(shiftDay(date, -1))} />
        <span className="font-semibold first-letter:uppercase" aria-live="polite">
          {label}
        </span>
        <IconButton
          icon="chevron"
          label={t('Neste dag', 'Next day')}
          disabled={date >= today}
          className="disabled:opacity-25"
          onClick={() => setDate(shiftDay(date, 1))}
        />
      </div>

      <section className="home-block mb-4">
        <DaySummary sum={sum} goal={goal} />
        {!goal && (
          <button type="button" className="mt-2 text-sm text-accent-ink underline" onClick={() => setGoalOpen(true)}>
            {t('Sett et mål for dagen', 'Set a daily goal')}
          </button>
        )}
      </section>

      <Button full icon="plus" onClick={() => setAdding(true)}>
        {t('Legg til mat', 'Add food')}
      </Button>

      {entries.length === 0 && (
        <p className="mt-6 text-center text-sm text-muted">{t('Ingenting logget denne dagen ennå.', 'Nothing logged this day yet.')}</p>
      )}

      {/* Hvert måltid er en grå boks som åpnes ved trykk. Each meal is a grey box that opens on tap. */}
      <div className="mt-4 flex flex-col gap-2">
        {MEALS.map((m) => {
          const list = entries.filter((e) => e.meal === m);
          if (!list.length) return null;
          const isOpen = open.includes(m);
          return (
            <section key={m} className="card overflow-hidden" aria-label={mealName(m)} data-meal={m}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]))}
                className="flex min-h-14 w-full items-center gap-3 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{mealName(m)}</span>
                  <span className="block text-[13px] text-pencil">
                    {list.length} {list.length === 1 ? t('matvare', 'item') : t('matvarer', 'items')}
                  </span>
                </span>
                <span className="font-num shrink-0">{num(totals(list).kcal, 0)} kcal</span>
                <Icon name="chevron" size={16} className={`shrink-0 text-faint transition-transform ${isOpen ? 'rotate-90' : ''}`} />
              </button>
              {isOpen && (
                <ul className="border-t border-line">
                  {list.map((f) => (
                    <li key={f.id} className="border-b border-line/60 last:border-b-0">
                      <button
                        type="button"
                        onClick={() => setEditing(f)}
                        className="flex min-h-12 w-full items-center gap-3 py-2 text-left active:bg-raised"
                      >
                        <span className="min-w-0 flex-1 truncate">{f.name}</span>
                        <span className="font-num shrink-0 text-muted">{num(f.kcal, 0)}</span>
                      </button>
                    </li>
                  ))}
                  <li>
                    <button
                      type="button"
                      onClick={() => setAdding(m)}
                      className="flex min-h-11 w-full items-center gap-2 text-left text-sm font-medium text-muted"
                    >
                      <Icon name="plus" size={16} />
                      {t(`Legg til i ${mealName(m).toLowerCase()}`, `Add to ${mealName(m).toLowerCase()}`)}
                    </button>
                  </li>
                </ul>
              )}
            </section>
          );
        })}
      </div>

      <Sheet open={adding !== false} onClose={() => setAdding(false)} title={t('Legg til mat', 'Add food')}>
        <FoodForm key={String(adding)} date={date} meal={typeof adding === 'string' ? adding : undefined} onDone={() => setAdding(false)} />
      </Sheet>
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={t('Endre', 'Edit')}>
        {editing && (
          <>
            <FoodForm key={editing.id} date={editing.date} entry={editing} onDone={() => setEditing(null)} />
            <Button variant="danger" full icon="trash" className="mt-2" onClick={() => void remove(editing)}>
              {t('Slett', 'Delete')}
            </Button>
          </>
        )}
      </Sheet>
      <GoalSheet open={goalOpen} onClose={() => setGoalOpen(false)} />
    </Page>
  );
}

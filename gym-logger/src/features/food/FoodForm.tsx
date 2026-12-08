import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { FOOD_NAME_MAX, MEALS, addFood, mealFor, recentFoods, updateFood } from '../../db/repo';
import type { FoodEntry, Meal } from '../../db/types';
import { Button, Chip, inputClass } from '../../components/ui';
import { num, parseNum } from '../../lib/format';
import { buzz } from '../../lib/haptics';
import { t } from '../../i18n';
import { FoodSearch, type Picked } from './FoodSearch';
import { Icon } from '../../components/Icon';

export const mealName = (m: Meal) =>
  ({
    breakfast: t('Frokost', 'Breakfast'),
    lunch: t('Lunsj', 'Lunch'),
    dinner: t('Middag', 'Dinner'),
    snack: t('Mellommåltid', 'Snack'),
  })[m];

const str = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v).replace('.', ','));
const opt = (s: string) => (s.trim() ? parseNum(s) : null);

/**
 * Skjema for én matvare: navn, kalorier, valgfrie makroer og måltid. Tidligere matvarer vises øverst
 * og fyller inn skjemaet med ett trykk. Brukes i kaloridagboka og i Start-arket.
 * One food: name, calories, optional macros and meal. Recent foods fill the form in one tap.
 */
export function FoodForm({
  date,
  entry,
  meal: startMeal,
  onDone,
}: {
  date: string;
  entry?: FoodEntry;
  /** Måltidet som er valgt fra start (f.eks. fra «Legg til i Frokost»). The meal chosen from the start. */
  meal?: Meal;
  onDone?: () => void;
}) {
  const recent = useLiveQuery(() => (entry ? Promise.resolve([]) : recentFoods(8)), [entry], []);
  const [name, setName] = useState(entry?.name ?? '');
  const [kcal, setKcal] = useState(str(entry?.kcal));
  const [protein, setProtein] = useState(str(entry?.protein));
  const [carbs, setCarbs] = useState(str(entry?.carbs));
  const [fat, setFat] = useState(str(entry?.fat));
  const [meal, setMeal] = useState<Meal>(entry?.meal ?? startMeal ?? mealFor(new Date()));
  const ok = name.trim().length > 0 && kcal.trim().length > 0 && parseNum(kcal) >= 0;

  // Ny nøkkel etter lagring nullstiller søket. A new key after saving resets the search.
  const [round, setRound] = useState(0);
  // Søk er hovedveien; «Egendefinert» viser feltene for egen mat. Search first; «Custom» shows the fields.
  const [custom, setCustom] = useState(!!entry);
  const [picked, setPicked] = useState(false);
  const fromSearch = (p: Picked | null) => {
    setPicked(!!p);
    setName(p?.name ?? '');
    setKcal(p ? str(p.kcal) : '');
    setProtein(str(p?.protein));
    setCarbs(str(p?.carbs));
    setFat(str(p?.fat));
  };

  const fill = (f: Pick<FoodEntry, 'name' | 'kcal' | 'protein' | 'carbs' | 'fat'>) => {
    setName(f.name);
    setKcal(str(f.kcal));
    setProtein(str(f.protein));
    setCarbs(str(f.carbs));
    setFat(str(f.fat));
  };

  const save = async () => {
    if (!ok) return;
    const input = { date, meal, name, kcal: parseNum(kcal), protein: opt(protein), carbs: opt(carbs), fat: opt(fat) };
    if (entry) await updateFood(entry.id, input);
    else await addFood(input);
    void buzz(15);
    if (!entry) {
      setName('');
      setKcal('');
      setProtein('');
      setCarbs('');
      setFat('');
      setRound((n) => n + 1);
      setPicked(false);
      setCustom(false);
    }
    onDone?.();
  };

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {!custom && <FoodSearch key={round} onPick={fromSearch} />}
      {!custom && !picked && (
        <Button variant="secondary" full icon="edit" onClick={() => setCustom(true)}>
          {t('Egendefinert', 'Custom')}
        </Button>
      )}
      {custom && !entry && (
        <button
          type="button"
          className="flex items-center gap-1 self-start text-sm text-accent-ink"
          onClick={() => {
            setCustom(false);
            fromSearch(null);
          }}
        >
          <Icon name="search" size={16} />
          {t('Søk etter mat i stedet', 'Search for food instead')}
        </button>
      )}
      {!picked && !entry && recent.length > 0 && (
        <div>
          <span className="mb-1.5 block text-[15px] font-semibold text-muted">{t('Spist før', 'Eaten before')}</span>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" style={{ scrollbarWidth: 'none' }}>
            {recent.map((f) => (
              <Chip
                key={f.id}
                onClick={() => {
                  fill(f);
                  setCustom(true);
                }}
              >
                {f.name} · <span className="font-num">{num(f.kcal, 0)}</span>
              </Chip>
            ))}
          </div>
        </div>
      )}
      {custom && (
        <>
          <div className="grid grid-cols-[1fr_7rem] gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-sm text-muted">{t('Hva spiste du?', 'What did you eat?')}</span>
              <input
                className={inputClass}
                value={name}
                maxLength={FOOD_NAME_MAX}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('F.eks. Havregrøt', 'E.g. Oatmeal')}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm text-muted">kcal</span>
              <input
                className={`${inputClass} font-num`}
                inputMode="decimal"
                value={kcal}
                onChange={(e) => setKcal(e.target.value)}
                placeholder="0"
              />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                [t('Protein (g)', 'Protein (g)'), protein, setProtein],
                [t('Karbo (g)', 'Carbs (g)'), carbs, setCarbs],
                [t('Fett (g)', 'Fat (g)'), fat, setFat],
              ] as const
            ).map(([label, v, set]) => (
              <label key={label} className="flex flex-col gap-1">
                <span className="text-sm text-muted">{label}</span>
                <input
                  className={`${inputClass} font-num`}
                  inputMode="decimal"
                  value={v}
                  onChange={(e) => set(e.target.value)}
                  placeholder="–"
                />
              </label>
            ))}
          </div>
        </>
      )}
      {(custom || picked) && (
        <>
          <div role="radiogroup" aria-label={t('Måltid', 'Meal')} className="flex flex-wrap gap-2">
            {MEALS.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={meal === m}
                onClick={() => setMeal(m)}
                className={`min-h-9 rounded-full border px-3 text-sm ${meal === m ? 'border-accent bg-accent text-on-accent' : 'border-transparent bg-raised text-ink'}`}
              >
                {mealName(m)}
              </button>
            ))}
          </div>
          <Button type="submit" full icon={entry ? 'check' : 'plus'} disabled={!ok}>
            {entry ? t('Lagre', 'Save') : t('Legg til', 'Add')}
          </Button>
        </>
      )}
    </form>
  );
}

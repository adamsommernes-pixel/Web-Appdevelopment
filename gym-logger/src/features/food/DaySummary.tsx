import type { FoodTotals } from '../../db/repo';
import { num } from '../../lib/format';
import { t } from '../../i18n';

/**
 * Dagens tall: kcal mot målet som en tynn strek, og makroene på én linje.
 * Today's figures: calories against the goal as a hairline, and macros on one line.
 */
export function DaySummary({ sum, goal }: { sum: FoodTotals; goal: { kcal: number; protein: number | null } | null }) {
  const left = goal ? goal.kcal - sum.kcal : null;
  const pct = goal ? Math.min(100, (sum.kcal / goal.kcal) * 100) : 0;
  return (
    <div data-food-summary>
      <div className="flex items-baseline justify-between gap-3">
        <div className="font-num text-3xl">
          {num(sum.kcal, 0)}
          {goal && <span className="text-base text-pencil"> / {num(goal.kcal, 0)}</span>}
          <span className="ml-1 text-sm text-muted">kcal</span>
        </div>
        {left !== null && (
          <span className={`text-sm ${left < 0 ? 'text-warn' : 'text-muted'}`}>
            {left >= 0 ? `${num(left, 0)} ${t('igjen', 'left')}` : `${num(-left, 0)} ${t('over', 'over')}`}
          </span>
        )}
      </div>
      {goal && (
        <div
          className="mt-2 h-1 overflow-hidden rounded-full bg-line"
          role="progressbar"
          aria-label={t('Kalorier i dag', 'Calories today')}
          aria-valuemin={0}
          aria-valuemax={goal.kcal}
          aria-valuenow={sum.kcal}
        >
          <div className="bar-grow h-full bg-mark" style={{ width: `${pct}%` }} />
        </div>
      )}
      <div className="font-num mt-2 flex gap-4 text-sm text-muted">
        <span>
          P {num(sum.protein, 0)}
          {goal?.protein ? `/${num(goal.protein, 0)}` : ''} g
        </span>
        <span>K {num(sum.carbs, 0)} g</span>
        <span>F {num(sum.fat, 0)} g</span>
      </div>
    </div>
  );
}

import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { foodForDay, totals } from '../../db/repo';
import { useSetting } from '../../lib/settings';
import { toDateInput } from '../../lib/format';
import { t } from '../../i18n';
import { DaySummary } from './DaySummary';
import { useFoodGoal } from './goal';

/**
 * Kalorier i dag på Hjem. Vises bare når kaloridagboka er slått på.
 * Today's calories on Home, only when the calorie diary is turned on.
 */
export function FoodBlock() {
  const navigate = useNavigate();
  const goal = useFoodGoal();
  const on = useSetting('calories');
  const today = toDateInput(new Date());
  const data = useLiveQuery(async () => ({ entries: await foodForDay(today) }), [today]);
  if (!on || !data) return null;
  return (
    <section className="home-block" aria-labelledby="food-title" data-home-food>
      <button type="button" className="block w-full text-left" onClick={() => navigate('/food')}>
        <h2 id="food-title" className="mb-2 text-[15px] font-semibold text-muted">
          {t('Kalorier i dag', 'Calories today')}
        </h2>
        <DaySummary sum={totals(data.entries)} goal={goal} />
      </button>
    </section>
  );
}

import { describe, expect, it } from 'vitest';
import { groupByWhen } from './inboxGroups';

describe('groupByWhen', () => {
  // Torsdag 10. desember 2026 kl. 15 lokal tid. Thursday.
  const now = new Date(2026, 11, 10, 15).getTime();
  const at = (d: number, h = 9) => ({ created_at: new Date(2026, 11, d, h).toISOString(), id: `${d}-${h}` });

  it('i dag, denne uka (fra mandag) og tidligere, i samme rekkefølge', () => {
    const groups = groupByWhen([at(10, 14), at(10, 1), at(8), at(7, 0), at(6), at(1)], now);
    expect(groups.map((g) => [g.key, g.items.map((i) => i.id)])).toEqual([
      ['today', ['10-14', '10-1']],
      ['week', ['8-9', '7-0']],
      ['earlier', ['6-9', '1-9']],
    ]);
  });

  it('tomme grupper vises ikke', () => {
    expect(groupByWhen([at(1)], now).map((g) => g.key)).toEqual(['earlier']);
  });
});

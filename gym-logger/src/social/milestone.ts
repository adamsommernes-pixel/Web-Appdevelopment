/**
 * Milepæler for antall økter: første, 10., 25., 50., 100. og så videre. Bare selve milepælen deles i feeden,
 * aldri det vanlige antallet. Workout-count milestones; only the milestone itself is shared, never the plain count.
 */
const MILESTONES = [1, 10, 25, 50, 100, 150, 200, 250, 300, 400, 500];

export function milestoneFor(n: number): number | undefined {
  if (MILESTONES.includes(n)) return n;
  return n > 500 && n % 250 === 0 ? n : undefined;
}

import { lazy } from 'react';

// Sider med grafer og matvaretabellen er store, så de ligger i egne filer. De lastes i ledig tid etter oppstart
// (og når en fane trykkes), så de er klare før de åpnes i stedet for å vise en tom side første gang.
// Big pages live in their own chunks. They load in idle time after start-up (and on tab press),
// so they are ready before they open instead of showing a blank page the first time.

const loaders = {
  progress: () => import('../features/progress/ProgressList'),
  exercise: () => import('../features/exercise/ExerciseDetail'),
  food: () => import('../features/food/FoodPage'),
};

export type PageName = keyof typeof loaders;

export const ProgressList = lazy(() => loaders.progress().then((m) => ({ default: m.ProgressList })));
export const ExerciseDetail = lazy(() => loaders.exercise().then((m) => ({ default: m.ExerciseDetail })));
export const FoodPage = lazy(() => loaders.food().then((m) => ({ default: m.FoodPage })));

/** Last én side nå (f.eks. når fanen trykkes). Feil ignoreres: siden lastes på vanlig måte når den åpnes. */
export function preloadPage(name: PageName) {
  void loaders[name]().catch(() => {});
}

type IdleWindow = Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };

/** Kjør når nettleseren har ledig tid (Safari mangler requestIdleCallback, så da etter en kort pause). */
function whenIdle(cb: () => void) {
  const w = window as IdleWindow;
  if (w.requestIdleCallback) w.requestIdleCallback(cb, { timeout: 3000 });
  else setTimeout(cb, 200);
}

let started = false;

/**
 * Forhåndslast de store sidene etter oppstart, én om gangen i ledig tid, så det ikke tar tid fra første visning.
 * Hoppes over med «Spar data». Preload the big pages after start-up, one per idle slot; skipped with Save-Data.
 */
export function preloadPagesWhenIdle(delayMs = 1200) {
  if (started || typeof window === 'undefined') return;
  started = true;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  const queue: PageName[] = ['progress', 'exercise', 'food'];
  const next = () => {
    const name = queue.shift();
    if (!name) return;
    whenIdle(() => {
      loaders[name]()
        .catch(() => {})
        .finally(next);
    });
  };
  setTimeout(next, delayMs);
}

import { lazy } from 'react';

// Sider som ikke trengs ved oppstart ligger i egne filer, så appen starter med mindre kode. De lastes i ledig tid etter
// oppstart (og når en lenke eller fane trykkes), så de er klare før de åpnes i stedet for å vise en tom side første gang.
// Pages not needed at start-up live in their own chunks, so the app starts with less code. They load in idle time
// after start-up (and when a link or tab is pressed), so they are ready before they open.

const loaders = {
  progress: () => import('../features/progress/ProgressList'),
  exercise: () => import('../features/exercise/ExerciseDetail'),
  routine: () => import('../features/routines/RoutinePage'),
  summary: () => import('../features/summary/Summary'),
  workoutDetail: () => import('../features/history/WorkoutDetail'),
  settings: () => import('../features/settings/SettingsPage'),
  level: () => import('../features/level/LevelPage'),
  social: () => import('../features/social/SocialPage'),
  person: () => import('../features/social/PersonPage'),
  routineEditor: () => import('../features/routines/RoutineEditor'),
  bodyweight: () => import('../features/bodyweight/BodyweightPage'),
  editProfile: () => import('../features/profile/EditProfile'),
  food: () => import('../features/food/FoodPage'),
  activity: () => import('../features/social/ActivityPage'),
  challenge: () => import('../features/social/ChallengePage'),
  inbox: () => import('../features/social/InboxPage'),
  coach: () => import('../features/coach/CoachPage'),
  programs: () => import('../features/routines/ProgramsPage'),
  privacy: () => import('../features/legal/PrivacyPage'),
  terms: () => import('../features/legal/TermsPage'),
};

export type PageName = keyof typeof loaders;

/** Hver fil lastes bare én gang; et nytt forsøk etter en feil (f.eks. uten nett) er lov. Load each chunk once. */
const loading = new Map<PageName, Promise<unknown>>();
function load<N extends PageName>(name: N): ReturnType<(typeof loaders)[N]> {
  let p = loading.get(name);
  if (!p) {
    p = loaders[name]().catch((e: unknown) => {
      loading.delete(name);
      throw e;
    });
    loading.set(name, p);
  }
  return p as ReturnType<(typeof loaders)[N]>;
}

export const ProgressList = lazy(() => load('progress').then((m) => ({ default: m.ProgressList })));
export const ExerciseDetail = lazy(() => load('exercise').then((m) => ({ default: m.ExerciseDetail })));
export const RoutinePage = lazy(() => load('routine').then((m) => ({ default: m.RoutinePage })));
export const Summary = lazy(() => load('summary').then((m) => ({ default: m.Summary })));
export const WorkoutDetail = lazy(() => load('workoutDetail').then((m) => ({ default: m.WorkoutDetail })));
export const SettingsPage = lazy(() => load('settings').then((m) => ({ default: m.SettingsPage })));
export const LevelPage = lazy(() => load('level').then((m) => ({ default: m.LevelPage })));
export const SocialPage = lazy(() => load('social').then((m) => ({ default: m.SocialPage })));
export const PersonPage = lazy(() => load('person').then((m) => ({ default: m.PersonPage })));
export const RoutineEditor = lazy(() => load('routineEditor').then((m) => ({ default: m.RoutineEditor })));
export const BodyweightPage = lazy(() => load('bodyweight').then((m) => ({ default: m.BodyweightPage })));
export const EditProfile = lazy(() => load('editProfile').then((m) => ({ default: m.EditProfile })));
export const FoodPage = lazy(() => load('food').then((m) => ({ default: m.FoodPage })));
export const ActivityPage = lazy(() => load('activity').then((m) => ({ default: m.ActivityPage })));
export const ChallengePage = lazy(() => load('challenge').then((m) => ({ default: m.ChallengePage })));
export const InboxPage = lazy(() => load('inbox').then((m) => ({ default: m.InboxPage })));
export const CoachPage = lazy(() => load('coach').then((m) => ({ default: m.CoachPage })));
export const ProgramsPage = lazy(() => load('programs').then((m) => ({ default: m.ProgramsPage })));
export const PrivacyPage = lazy(() => load('privacy').then((m) => ({ default: m.PrivacyPage })));
export const TermsPage = lazy(() => load('terms').then((m) => ({ default: m.TermsPage })));

/** Last én side nå (f.eks. når en lenke trykkes). Feil ignoreres: siden lastes på vanlig måte når den åpnes. */
export function preloadPage(name: PageName) {
  load(name).catch(() => {});
}

/** Hvilken side en adresse i appen åpner, for forhåndslasting ved trykk. Which page a path opens. */
export function pageFor(path: string): PageName | null {
  const p = path.replace(/^#/, '').split('?')[0];
  if (p === '/progress') return 'progress';
  if (p.startsWith('/exercise/')) return 'exercise';
  if (p === '/routines/new' || /^\/routines\/[^/]+\/edit$/.test(p)) return 'routineEditor';
  if (p.startsWith('/routines/')) return 'routine';
  if (p.startsWith('/summary/')) return 'summary';
  if (/^\/history\/[^/]+/.test(p)) return 'workoutDetail';
  if (p === '/settings') return 'settings';
  if (p === '/level') return 'level';
  if (p === '/social') return 'social';
  if (p.startsWith('/u/')) return 'person';
  if (p === '/bodyweight') return 'bodyweight';
  if (p === '/profile/edit') return 'editProfile';
  if (p === '/food') return 'food';
  if (p.startsWith('/activity/')) return 'activity';
  if (p.startsWith('/challenge/')) return 'challenge';
  if (p === '/inbox') return 'inbox';
  if (p === '/coach') return 'coach';
  if (p === '/programs') return 'programs';
  if (p === '/privacy') return 'privacy';
  if (p === '/terms') return 'terms';
  return null;
}

/**
 * Et trykk på en lenke starter lastingen av siden den åpner, før klikket er ferdig (ca. 100 ms forsprang).
 * Pressing a link starts loading its page before the click completes.
 */
export function preloadOnPress() {
  if (typeof document === 'undefined') return;
  document.addEventListener(
    'pointerdown',
    (e) => {
      const a = (e.target as Element | null)?.closest?.('a[href]');
      const href = a?.getAttribute('href');
      const name = href ? pageFor(href) : null;
      if (name) preloadPage(name);
    },
    { capture: true, passive: true },
  );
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
 * Forhåndslast sidene etter oppstart, én om gangen i ledig tid, de mest brukte først, så det ikke tar tid fra første
 * visning. Hoppes over med «Spar data» (da lastes sidene ved trykk). Preload pages one per idle slot, most used first.
 */
export function preloadPagesWhenIdle(delayMs = 1200) {
  if (started || typeof window === 'undefined') return;
  started = true;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  const queue = Object.keys(loaders) as PageName[];
  const next = () => {
    const name = queue.shift();
    if (!name) return;
    whenIdle(() => {
      load(name)
        .catch(() => {})
        .finally(next);
    });
  };
  setTimeout(next, delayMs);
}

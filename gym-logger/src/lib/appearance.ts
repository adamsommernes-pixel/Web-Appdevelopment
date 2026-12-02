import { useSyncExternalStore } from 'react';
import { reapplyAccent } from './theme';

// Utseende: System, Lys eller Mørk. Lagres på enheten (gjelder også før innlogging) og settes som
// data-theme på <html>, som bytter fargene i index.css. Appearance per device, applied as data-theme.
export type Appearance = 'system' | 'light' | 'dark';
const KEY = 'repgrade.appearance';
const listeners = new Set<() => void>();

export function getAppearance(): Appearance {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'system' || v === 'light' || v === 'dark' ? v : 'dark';
  } catch {
    return 'dark';
  }
}

const media = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null);

/** Det som faktisk vises nå. What is shown right now. */
export function resolvedTheme(a: Appearance = getAppearance()): 'light' | 'dark' {
  if (a === 'system') return media()?.matches ? 'light' : 'dark';
  return a;
}

export function applyAppearance() {
  const theme = resolvedTheme();
  const root = document.documentElement;
  root.dataset.theme = theme;
  // Statuslinja og nettleserens ramme følger bakgrunnen. Status bar follows the background.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f2f2f7' : '#000000');
  reapplyAccent();
}

export function setAppearance(a: Appearance) {
  try {
    localStorage.setItem(KEY, a);
  } catch {
    // Privat modus: gjelder bare til appen lukkes. Private mode: lasts until the app closes.
  }
  applyAppearance();
  listeners.forEach((l) => l());
}

/** Kalles én gang ved oppstart: sett tema og følg systemet når «System» er valgt. Call once at start-up. */
export function initAppearance() {
  applyAppearance();
  media()?.addEventListener?.('change', () => {
    if (getAppearance() === 'system') applyAppearance();
  });
}

export function useAppearance(): Appearance {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, getAppearance);
}

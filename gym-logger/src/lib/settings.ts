import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/dexie';

export interface Settings {
  unit: 'kg' | 'lbs';
  /** Standard hviletid i sekunder. */
  defaultRest: number;
  /** Aktiv hviletimer: når den er ferdig (ms) og hvor lang den var. */
  restTimer: { endAt: number; total: number } | null;
  /** Stangvekt i kg for platekalkulatoren. */
  barWeight: number;
  /** Skiver som finnes på gymmen (kg). */
  plates: number[];
  sound: boolean;
  haptics: boolean;
  /** Varsel fra serveren når pausen er over (virker med låst skjerm). Per enhet. */
  restPush: boolean;
  /** Valgt tidsrom for data og grafer (felles for alle sider). */
  statsRange: import('./range').Range;
  /** Løft brukeren har sagt at de ikke trener lenger (øvelses-id → tidspunkt). Varsles ikke om. */
  retiredLifts: Record<string, string>;
  /** Manual-merknaden er skjult til antall fullførte økter når dette tallet. */
  perHandHintHideUntil: number;
  /** Manualøvelser brukeren har bekreftet at er logget riktig (ingen ny sjekk). */
  dumbbellChecked: string[];
  /** Hold skjermen på mens en økt pågår. */
  keepAwake: boolean;
  /** Øvelser merket med stjerne, vises først i øvelsesvelgeren. */
  favorites: string[];
  /** Økter brukeren ikke vil dele i den sosiale feeden. */
  socialUnshared: string[];
  /** RepGrade Coach er slått på (fra når, for variasjon hver 5. uke). null = av. */
  coach: { since: string } | null;
  /** Coach-endringer brukeren har angret for neste økt («dag:øvelse»). Tømmes når økta startes. */
  coachUndo: string[];
  /** Brukerens rekkefølge på Coach-dagene, per program (dagnavn). The user's order of Coach days per program. */
  coachOrder: Record<string, string[]>;
  /** Dagen brukeren har valgt som neste i Coach, og når. The day picked as next, and when. */
  coachNext: { day: string; at: string } | null;
  /**
   * Mål i kaloridagboka (kcal og gram protein per dag). null = ikke satt.
   * Med `smart` regnes målet ut på nytt fra vekt og profil (src/lib/calorieGoal.ts); kcal/protein er da siste
   * utregnede verdi, brukt hvis noe mangler. Uten `smart` er det brukerens egne mål.
   */
  foodGoal: {
    kcal: number;
    protein: number | null;
    smart?: { aim: import('./calorieGoal').Aim; everyday: import('./calorieGoal').Everyday };
  } | null;
  /** Kaloridagbok på eller av. null = ikke spurt ennå (spørres i oppstarten, eller én gang for eksisterende brukere). */
  calories: boolean | null;
}

export const DEFAULTS: Settings = {
  unit: 'kg',
  defaultRest: 90,
  restTimer: null,
  barWeight: 20,
  plates: [25, 20, 15, 10, 5, 2.5, 1.25],
  sound: true,
  haptics: true,
  restPush: false,
  statsRange: { kind: '3m' },
  retiredLifts: {},
  perHandHintHideUntil: 0,
  dumbbellChecked: [],
  keepAwake: true,
  favorites: [],
  socialUnshared: [],
  coach: null,
  coachUndo: [],
  coachOrder: {},
  coachNext: null,
  foodGoal: null,
  calories: null,
};

export async function toggleFavorite(exerciseId: string) {
  const favs = await getSetting('favorites');
  await setSetting('favorites', favs.includes(exerciseId) ? favs.filter((f) => f !== exerciseId) : [...favs, exerciseId]);
}

export async function getSetting<K extends keyof Settings>(key: K): Promise<Settings[K]> {
  const row = await db.kv.get(key);
  return (row?.value as Settings[K]) ?? DEFAULTS[key];
}

export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  await db.kv.put({ key, value });
}

export function useSetting<K extends keyof Settings>(key: K): Settings[K] {
  return useLiveQuery(() => getSetting(key), [key], DEFAULTS[key]);
}

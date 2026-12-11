import { locale } from '../i18n';

// Å lage en ny dato- eller tallformaterer koster mye (det skjer bak hvert toLocaleDateString-kall med valg).
// Lister med mange datoer bruker derfor de samme formatererne om igjen. Same output as toLocale*String.
// Creating a formatter is costly (each toLocaleDateString call with options makes one), so lists reuse them.

const dates = new Map<string, Intl.DateTimeFormat>();
const nums = new Map<string, Intl.NumberFormat>();

/** Samme som `date.toLocaleDateString(locale(), opts)`, men raskere. */
export function formatDate(date: Date | number, opts: Intl.DateTimeFormatOptions): string {
  const key = `${locale()}|${JSON.stringify(opts)}`;
  let f = dates.get(key);
  if (!f) dates.set(key, (f = new Intl.DateTimeFormat(locale(), opts)));
  return f.format(date);
}

/** Samme som `n.toLocaleString(locale(), { maximumFractionDigits })`, men raskere. */
export function formatNumber(n: number, maximumFractionDigits: number): string {
  const key = `${locale()}|${maximumFractionDigits}`;
  let f = nums.get(key);
  if (!f) nums.set(key, (f = new Intl.NumberFormat(locale(), { maximumFractionDigits })));
  return f.format(n);
}

/**
 * Gjør tekst sammenlignbar for søk: små bokstaver, æ/ø/å skrevet om, aksenter,
 * mellomrom og bindestreker fjernet. «kneboy» finner da «Knebøy», og «mark loft» finner «Markløft».
 */
export function normalizeSearch(s: string): string {
  return s
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'o')
    .replace(/å/g, 'a')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function matchesSearch(text: string, query: string): boolean {
  const q = normalizeSearch(query);
  return !q || normalizeSearch(text).includes(q);
}

// Ord som betyr det samme på norsk og engelsk, så blandede søk som «decline benk» eller «skrå bench» virker.
// Words that mean the same in Norwegian and English, so mixed searches like "decline benk" work.
const SYNONYMS: [string, string][] = [
  ['benk', 'bench'],
  ['nedover', 'decline'],
  ['skra', 'incline'],
  ['manualer', 'dumbbell'],
  ['manual', 'dumbbell'],
  ['stang', 'barbell'],
  ['kabel', 'cable'],
  ['maskin', 'machine'],
  ['roing', 'row'],
  ['kneboy', 'squat'],
  ['markloft', 'deadlift'],
  ['utfall', 'lunge'],
  ['nedtrekk', 'pulldown'],
  ['skulder', 'shoulder'],
  ['bryst', 'chest'],
  ['tahev', 'calfraise'],
  ['sidehev', 'lateralraise'],
  ['bein', 'leg'],
  ['smal', 'close'],
  ['bred', 'wide'],
  ['staende', 'standing'],
  ['sittende', 'seated'],
  ['liggende', 'lying'],
  ['omvendt', 'reverse'],
  ['flies', 'flyes'],
];

function variants(word: string): string[] {
  const out = new Set([word]);
  for (let pass = 0; pass < 2; pass++)
    for (const v of [...out])
      for (const [a, b] of SYNONYMS) {
        if (v.includes(a)) out.add(v.replace(a, b));
        if (v.includes(b)) out.add(v.replace(b, a));
      }
  return [...out];
}

/**
 * Søk i flere navn (norsk og engelsk) på én gang: hvert ord i søket må finnes i ett av navnene,
 * i hvilken som helst rekkefølge. «decline benk», «bench decline» og «nedoverbenk» finner alle samme øvelse.
 * Search several names at once: every word must appear in one of them, in any order.
 */
export function matchesAnyName(names: string[], query: string): boolean {
  const words = query.split(/\s+/).map(normalizeSearch).filter(Boolean);
  if (!words.length) return true;
  const hay = names.map(normalizeSearch);
  if (hay.some((h) => h.includes(words.join('')))) return true;
  return words.every((w) => variants(w).some((v) => hay.some((h) => h.includes(v))));
}

import { ex, type LibraryEntry } from './types';

// Ballsport: én «set» er en kamp eller trening, logget i minutter med valgfri statistikk (src/lib/sports.ts).
// Ball sports: one "set" is a match or session, logged in minutes with optional stats.
const sport = (slug: string, name: string, secondary: LibraryEntry['guide']['secondary'], tip: string): LibraryEntry =>
  ex(
    slug,
    name,
    'Sport',
    'Annet',
    'sport',
    'Nybegynner',
    secondary,
    ['Varm opp i 5–10 minutter før kampen.', 'Logg én rad per kamp eller trening, med minutter.'],
    [tip],
    [],
  );

export const SPORT: LibraryEntry[] = [
  sport('fotball', 'Fotball', ['Bein', 'Kondisjon'], 'Legg til mål og målgivende om du vil.'),
  sport('basketball', 'Basketball', ['Bein', 'Kondisjon'], 'Legg til poeng, returer og assists om du vil.'),
  sport('handball', 'Håndball', ['Bein', 'Skuldre', 'Kondisjon'], 'Legg til mål, målgivende og redninger om du vil.'),
  sport('volleyball', 'Volleyball', ['Bein', 'Skuldre'], 'Legg til poeng, serveess og blokkeringer om du vil.'),
  sport('ishockey', 'Ishockey', ['Bein', 'Kondisjon'], 'Legg til mål og målgivende om du vil.'),
  sport('innebandy', 'Innebandy', ['Bein', 'Kondisjon'], 'Legg til mål og målgivende om du vil.'),
  sport('tennis', 'Tennis', ['Skuldre', 'Bein'], 'Legg til sett og game du vant om du vil.'),
  sport('padel', 'Padel', ['Skuldre', 'Bein'], 'Legg til sett og game du vant om du vil.'),
];

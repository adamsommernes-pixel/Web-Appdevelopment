import { e, type EnglishTuple } from './util';

// Ball sports.
const sport = (slug: string, name: string, tip: string) =>
  e(slug, name, ['Warm up for 5–10 minutes before the match.', 'Log one row per match or session, in minutes.'], [tip], []);

export const SPORT_EN: EnglishTuple[] = [
  sport('fotball', 'Football', 'Add goals and assists if you like.'),
  sport('basketball', 'Basketball', 'Add points, rebounds and assists if you like.'),
  sport('handball', 'Handball', 'Add goals, assists and saves if you like.'),
  sport('volleyball', 'Volleyball', 'Add points, aces and blocks if you like.'),
  sport('ishockey', 'Ice hockey', 'Add goals and assists if you like.'),
  sport('innebandy', 'Floorball', 'Add goals and assists if you like.'),
  sport('tennis', 'Tennis', 'Add sets and games won if you like.'),
  sport('padel', 'Padel', 'Add sets and games won if you like.'),
];

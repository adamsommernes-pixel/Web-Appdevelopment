import type { MuscleGroup } from '../db/types';

/**
 * Én fargetone per muskelgruppe. Brukes bare som små prikker og merker, så appens
 * svart-grønne uttrykk står urørt. Grønn er holdt av til aksenten.
 */
// Gråtoner, ikke farger: appen har én farge (brukerens), og den brukes bare for rekorder og fullførte sett.
// Navnet står alltid ved siden av. Muscle groups use grey tones; the user's colour is reserved for PRs and done sets.
export const MUSCLE_COLOR: Record<MuscleGroup, string> = {
  Bryst: '#d4d4d8',
  Rygg: '#b4b4ba',
  Skuldre: '#9c9ca3',
  Biceps: '#86868d',
  Triceps: '#a8a8ae',
  Underarmer: '#76767c',
  Bein: '#c4c4c9',
  Rumpe: '#909096',
  Mage: '#bcbcc1',
  Kondisjon: '#808086',
  Sport: '#98989e',
  Annet: '#6c6c72',
};

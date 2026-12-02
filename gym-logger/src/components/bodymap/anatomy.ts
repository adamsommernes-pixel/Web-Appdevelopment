// Muskelkart forfra og bakfra (viewBox 100 × 206), tegnet for RepGrade. Bare venstre halvdel er beskrevet;
// høyre halvdel speiles om midtlinja (x = 50), så figuren er helt symmetrisk. Punktene glattes til myke
// former i BodyMap. Hver del peker på en muskelgruppe i appen (null = hode, nakke, knær, hender og føtter).
// Muscle map drawn for RepGrade: only the left half is described and mirrored at x = 50.
import type { MuscleGroup } from '../../db/types';

export type Part = [group: MuscleGroup | null, muscle: string, points: number[]];

/** Speiler et polygon om midtlinja. Mirrors a polygon at x = 50. */
const mirror = (pts: number[]) => pts.map((v, i) => (i % 2 === 0 ? +(100 - v).toFixed(2) : v));

/** Venstre del + speilet høyre del. Left part plus its mirrored right part. */
const both = (parts: Part[]): Part[] => parts.flatMap(([g, m, p]) => [[g, m, p] as Part, [g, m, mirror(p)] as Part]);

const HEAD = [50, 3, 55.5, 4.5, 58.5, 10, 58.2, 16.5, 55, 22.5, 50, 25, 45, 22.5, 41.8, 16.5, 41.5, 10, 44.5, 4.5];

/** Omrisset av venstre halvdel, fra halsen rundt armen og ned beinet. The outline of the left half. */
const OUTLINE_LEFT = [
  50, 26, 45.5, 27, 44.5, 31.5, 38, 34.5, 30, 35.5, 23, 38.5, 19, 44, 17.6, 52, 16.8, 62, 15.6, 72, 14, 80, 11.8, 90, 9.8, 100, 8.4, 109, 7,
  114, 6.8, 120, 9.2, 124.5, 12.4, 123.5, 13.8, 117, 15, 110, 18, 100, 21.2, 90, 23.4, 81, 25.6, 70, 28.8, 60, 31.2, 66, 32.6, 78, 33.8, 90,
  33.2, 100, 31.6, 110, 30.2, 124, 30, 138, 31, 150, 31.6, 157, 30.2, 166, 30, 178, 31.6, 190, 31.4, 196, 28.6, 200, 30, 203.5, 37.5, 204,
  41.4, 201.5, 41.6, 194, 42.6, 182, 43.8, 168, 44.6, 158, 45.6, 150, 47.2, 136, 48.6, 122, 50, 114,
];

/** Silhuetten: begge halvdeler, hode og hals. The silhouette: both halves, head and neck. */
const body = (): number[][] => [OUTLINE_LEFT, mirror(OUTLINE_LEFT), HEAD, [45.5, 22, 54.5, 22, 55.5, 33, 44.5, 33]];

const FRONT_LEFT: Part[] = [
  [null, 'neck', [44.8, 27, 47.8, 30.8, 48.2, 35.8, 40.2, 37.2, 32.6, 37.4, 39.4, 33.8]],
  ['Skuldre', 'front_deltoids', [31.6, 37.6, 25.4, 39.2, 21, 43.4, 19.4, 50, 20, 56, 23.6, 53.2, 27, 47.6, 30.4, 42.6]],
  ['Bryst', 'chest', [49.2, 38, 40, 38.8, 33.4, 41.4, 30.8, 47, 31.8, 53.2, 36, 57, 43, 58.2, 49.2, 56.4]],
  ['Biceps', 'biceps', [26.6, 51.4, 23.2, 55.6, 21, 62, 20.2, 69.6, 21.4, 75.6, 24.4, 73.6, 26.6, 66, 28, 57.8]],
  ['Triceps', 'triceps', [20.2, 57.4, 18.6, 63, 17.8, 70.6, 18.2, 76, 19.4, 72, 19.6, 64]],
  ['Underarmer', 'forearm', [22.4, 79.6, 18.4, 81.2, 14.8, 88, 12, 97.4, 10.4, 106.4, 11.6, 110.4, 14.4, 107.6, 17.6, 98.6, 20.8, 89.6]],
  ['Mage', 'obliques', [41.4, 60.4, 35.4, 59.4, 33.4, 66.4, 34.2, 78, 35.6, 90, 40.8, 97.8, 41.8, 82]],
  ['Mage', 'abs', [43.8, 60.4, 49.2, 59.6, 49.2, 70, 43.6, 71]],
  ['Mage', 'abs', [43.6, 73.4, 49.2, 72.6, 49.2, 83.2, 43.4, 84]],
  ['Mage', 'abs', [43.4, 86.4, 49.2, 85.6, 49.2, 100.6, 45.4, 99.6, 43.6, 94]],
  ['Bein', 'quadriceps', [34.2, 104.6, 32, 116, 31.6, 130, 32.6, 142, 35.6, 149, 37.4, 138, 36.8, 122, 37, 108]],
  ['Bein', 'quadriceps', [39.4, 105.6, 38.2, 120, 38.8, 136, 41.2, 148.8, 45.2, 147.6, 46.8, 134, 47.4, 118, 45.6, 108.4]],
  ['Bein', 'abductors', [48.2, 113, 47.4, 121.4, 48.2, 128.4, 49.4, 120]],
  [null, 'knees', [32.4, 151, 37.2, 150.6, 42.2, 151.2, 44.2, 155.8, 40.4, 160, 34.4, 159.6, 31.8, 155.8]],
  ['Bein', 'calves', [31.6, 162.4, 30.4, 172, 31.2, 183.8, 34.2, 189.6, 36.4, 180, 36.2, 167.8, 34.4, 162]],
  ['Bein', 'calves', [38.4, 162, 37.6, 172, 38.6, 184, 41, 189.6, 43, 180.8, 43.8, 170.4, 42.4, 162.4]],
];

const BACK_LEFT: Part[] = [
  ['Skuldre', 'back_deltoids', [33, 36.8, 26.4, 38.4, 21.4, 42.6, 19.4, 49.8, 20.2, 55.6, 24, 52.4, 27.8, 46.4, 31, 41.2]],
  ['Rygg', 'upper_back', [37.6, 40.6, 32.2, 43.2, 30.6, 51, 31.4, 60.4, 34, 70, 38.8, 79.6, 44.6, 76.4, 44.4, 64, 42.2, 50.6]],
  ['Triceps', 'triceps', [26.4, 51.4, 22.6, 55.4, 19.8, 62.4, 18.8, 70.2, 20.6, 77.4, 23.8, 72.6, 25.8, 64.4, 27.6, 57.2]],
  ['Underarmer', 'forearm', [22.2, 80.8, 17.8, 83.2, 14.2, 90.6, 11.4, 99.6, 10.2, 107.4, 12.6, 110.6, 15.6, 104, 18.8, 95, 21.4, 87.6]],
  ['Rygg', 'lower_back', [47.6, 70.4, 42.6, 80.4, 41.6, 92.4, 45, 99.4, 49.2, 98.6, 49.2, 82]],
  ['Rumpe', 'gluteal', [49.2, 102.6, 41.4, 101.4, 34.4, 105.6, 32.4, 114, 33.8, 121.6, 39.4, 125.4, 46, 124, 49.2, 117.6]],
  ['Bein', 'hamstring', [33.8, 128.4, 32.2, 138, 32.6, 148, 35.6, 153.4, 38.8, 146.4, 39.4, 135.6, 38.2, 128]],
  ['Bein', 'hamstring', [41.4, 128, 41.2, 139.6, 42.8, 150.2, 45.8, 152.6, 47.4, 142.4, 47.4, 132, 45.8, 127.6]],
  [null, 'knees', [33.2, 155.4, 39.8, 155.2, 45.6, 155.8, 44.6, 160.6, 39, 161.4, 34, 160.4]],
  ['Bein', 'calves', [32.6, 163, 30.8, 171.6, 31.6, 182.4, 34.8, 187.6, 38.2, 182.8, 39, 172, 37.6, 163.4]],
  ['Bein', 'calves', [40.4, 163.4, 40, 173.6, 41.6, 184.6, 44.2, 187.6, 45.4, 178.4, 45.2, 168.8, 43.4, 163]],
];

export const FRONT: Part[] = [[null, 'head', HEAD], ...both(FRONT_LEFT)];

export const BACK: Part[] = [
  [null, 'head', HEAD],
  // Kappemuskelen er én midtstilt form. The trapezius is one shape on the midline.
  [
    'Rygg',
    'trapezius',
    [
      50, 24.6, 54.4, 29.6, 61.8, 34.6, 66.4, 37.2, 58.4, 42.4, 53.4, 54, 50.6, 66, 49.4, 66, 46.6, 54, 41.6, 42.4, 33.6, 37.2, 38.2, 34.6,
      45.6, 29.6,
    ],
  ],
  ...both(BACK_LEFT),
];

export const FRONT_BODY: number[][] = body();
export const BACK_BODY: number[][] = body();

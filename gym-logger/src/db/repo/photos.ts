// Forsidebilder for økter. Bare på enheten; publish.ts laster dem opp når økta deles i feeden.
// Workout cover photos, kept on the device.
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../dexie';
import type { WorkoutPhoto } from '../types';

export async function getPhoto(workoutId: string): Promise<WorkoutPhoto | undefined> {
  return db.photos.get(workoutId);
}

export async function setPhoto(workoutId: string, photo: Omit<WorkoutPhoto, 'workout_id' | 'updated_at'>): Promise<void> {
  await db.photos.put({ ...photo, workout_id: workoutId, updated_at: new Date().toISOString() });
}

export async function removePhoto(workoutId: string): Promise<void> {
  await db.photos.delete(workoutId);
}

/** Bildet som adresse til <img>, eller null. Frigjøres når det byttes eller komponenten forsvinner. */
export function usePhotoUrl(workoutId: string | undefined): string | null {
  const photo = useLiveQuery(() => (workoutId ? db.photos.get(workoutId) : undefined), [workoutId]);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!photo) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(new Blob([photo.data], { type: photo.type }));
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [photo]);
  return url;
}

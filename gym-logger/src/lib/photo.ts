// Gjør et bilde fra kamera eller bildebibliotek klart til lagring: snudd riktig, maks 1600 px på den lengste
// siden og JPEG, så et bilde fra telefonen (ofte 3–8 MB) blir rundt 200–400 kB.
// Prepares a camera or library photo: upright, at most 1600 px, JPEG.

export const MAX_SIDE = 1600;
export const QUALITY = 0.82;

/** Størrelsen bildet skal tegnes i: lengste side maks `max`, aldri forstørret. */
export function fitSize(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export interface PreparedPhoto {
  data: ArrayBuffer;
  type: string;
  width: number;
  height: number;
}

export class PhotoError extends Error {}

export async function preparePhoto(file: Blob): Promise<PreparedPhoto> {
  if (!file.type.startsWith('image/') && file.type !== '') throw new PhotoError('not an image');
  // createImageBitmap snur bildet etter EXIF-retningen (som kameraet setter).
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new PhotoError('unreadable');
  }
  const { width, height } = fitSize(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PhotoError('no canvas');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
  if (!blob) throw new PhotoError('encode failed');
  return { data: await blob.arrayBuffer(), type: 'image/jpeg', width, height };
}

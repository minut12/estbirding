// src/features/finds/photo.ts
// P219: a photo is drawn again before it leaves the device, so its location and other EXIF data stay behind.
import { FindError } from './findsApi';

/** [longest side, JPEG quality], tried in this order until the photo is small enough. */
const SIZES = [[1600, 0.82], [1600, 0.65], [1100, 0.65]] as const;
const MAX_BYTES = 1_400_000; // the bucket takes 1.5 MB

export async function preparePhoto(file: Blob, sizes: readonly (readonly [number, number])[] = SIZES, maxBytes = MAX_BYTES): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new FindError('photo_read');
  }
  try {
    for (const [side, quality] of sizes) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) break;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
      if (blob && blob.type === 'image/jpeg' && blob.size <= maxBytes) return blob;
    }
  } finally {
    bitmap.close();
  }
  throw new FindError('photo_read');
}

// src/features/finds/photo.ts
// P219: a photo is drawn again before it leaves the device, so its location and other EXIF data stay behind.
import { FindError } from './findsApi';

const MAX_SIDE = 1600;
const MAX_BYTES = 1_400_000; // the bucket takes 1.5 MB

export async function preparePhoto(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new FindError('photo_read');
  }
  try {
    for (const [side, quality] of [[MAX_SIDE, 0.82], [MAX_SIDE, 0.65], [1100, 0.65]] as const) {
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
      if (blob && blob.type === 'image/jpeg' && blob.size <= MAX_BYTES) return blob;
    }
  } finally {
    bitmap.close();
  }
  throw new FindError('photo_read');
}

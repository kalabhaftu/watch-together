import { MAX_ROOM_COVER_BYTES, MAX_ROOM_COVER_DIMENSION } from '../../../../../../packages/contracts/room-cover';

function encode(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => {
    if (blob) resolve(blob);
    else reject(new Error('The image could not be prepared.'));
  }, 'image/png'));
}

export async function normalizeRoomCover(file: File): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type.toLowerCase()) || !file.size || file.size > 10 * 1024 * 1024) {
    throw new Error('Choose a JPEG, PNG or WebP image up to 10 MiB.');
  }
  let image: ImageBitmap;
  try { image = await createImageBitmap(file); }
  catch { throw new Error('The selected image could not be opened.'); }
  try {
    if (image.width < 1 || image.height < 1 || image.width * image.height > 16_000_000) throw new Error('Choose an image with at most 16 million pixels.');
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image preparation is unavailable.');
    let scale = Math.min(1, MAX_ROOM_COVER_DIMENSION / Math.max(image.width, image.height));
    while (scale * Math.min(image.width, image.height) >= 1) {
      canvas.width = Math.max(1, Math.floor(image.width * scale));
      canvas.height = Math.max(1, Math.floor(image.height * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const result = await encode(canvas);
      if (result.size <= MAX_ROOM_COVER_BYTES) return result;
      scale *= 0.75;
    }
    throw new Error('The image could not be reduced enough. Choose another image.');
  } finally { image.close(); }
}

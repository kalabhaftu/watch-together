import {
  MAX_PROFILE_PHOTO_BYTES,
  MAX_PROFILE_PHOTO_DIMENSION,
  MAX_PROFILE_PHOTO_SOURCE_BYTES,
} from '../../../packages/contracts/profile-photos';

const MAX_PROFILE_PHOTO_PIXELS = 16_000_000;
const ACCEPTED_SOURCE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function encodePng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The selected image could not be prepared. Choose another image.'));
    }, 'image/png');
  });
}

export async function normalizeDesktopProfilePhoto(file: File): Promise<Blob> {
  if (!ACCEPTED_SOURCE_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Choose a JPEG, PNG, or WebP image.');
  }
  if (file.size < 1 || file.size > MAX_PROFILE_PHOTO_SOURCE_BYTES) {
    throw new Error(`Choose an image no larger than ${MAX_PROFILE_PHOTO_SOURCE_BYTES / 1024 / 1024} MiB.`);
  }

  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new Error('That image could not be opened. Choose a valid JPEG, PNG, or WebP file.');
  }

  try {
    if (image.width < 1 || image.height < 1 || image.width * image.height > MAX_PROFILE_PHOTO_PIXELS) {
      throw new Error('Choose an image with no more than 16 million pixels.');
    }

    const cropSize = Math.min(image.width, image.height);
    const sourceX = Math.floor((image.width - cropSize) / 2);
    const sourceY = Math.floor((image.height - cropSize) / 2);
    let outputSize = Math.max(1, Math.min(cropSize, MAX_PROFILE_PHOTO_DIMENSION));
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) throw new Error('Image preparation is unavailable in this desktop runtime.');

    while (true) {
      canvas.width = outputSize;
      canvas.height = outputSize;
      context.clearRect(0, 0, outputSize, outputSize);
      context.drawImage(image, sourceX, sourceY, cropSize, cropSize, 0, 0, outputSize, outputSize);
      const normalized = await encodePng(canvas);
      if (normalized.size <= MAX_PROFILE_PHOTO_BYTES) return normalized;
      if (outputSize <= 32) throw new Error('That image cannot be reduced enough. Choose a simpler image.');
      outputSize = Math.max(32, Math.floor(outputSize * 0.75));
    }
  } finally {
    image.close();
  }
}

const MP4_FAMILY_EXTENSIONS = new Set(['.mp4', '.m4v', '.mov']);
const EBML_EXTENSIONS = new Set(['.webm', '.mkv']);

export function mediaFileNameMatchesContainer(fileName: string, header: Buffer): boolean {
  const extension = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
  if (MP4_FAMILY_EXTENSIONS.has(extension)) return header.length >= 8 && header.toString('ascii', 4, 8) === 'ftyp';
  if (EBML_EXTENSIONS.has(extension)) return header.length >= 4 && header.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  return false;
}

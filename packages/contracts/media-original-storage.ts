const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const MEDIA_ORIGINAL_PREFIX = 'media-originals/';

export function mediaOriginalKey(ownerId: string, assetId: string): string {
  const owner = ownerId.toLowerCase();
  const asset = assetId.toLowerCase();
  if (!UUID.test(owner) || !UUID.test(asset)) throw new Error('MEDIA_STORAGE_IDENTIFIER_INVALID');
  return `${MEDIA_ORIGINAL_PREFIX}${owner}/${asset}.bin`;
}

export function mediaOriginalOwner(key: string): string | null {
  const match = /^media-originals\/([0-9a-f-]{36})\/([0-9a-f-]{36})\.bin$/.exec(key);
  if (!match || !UUID.test(match[1]!) || !UUID.test(match[2]!)) return null;
  return mediaOriginalKey(match[1]!, match[2]!) === key ? match[1]! : null;
}

export function mediaOriginalOwnerPrefix(ownerId: string): string {
  const owner = ownerId.toLowerCase();
  if (!UUID.test(owner)) throw new Error('MEDIA_STORAGE_IDENTIFIER_INVALID');
  return `${MEDIA_ORIGINAL_PREFIX}${owner}/`;
}

/** The database records the backend for new originals so a configuration change cannot erase their metadata. */
export function mediaOriginalStorageKey(ownerId: string, assetId: string, remote = false): string {
  mediaOriginalKey(ownerId, assetId);
  const logical = `${ownerId.toLowerCase()}/${assetId.toLowerCase()}`;
  return remote ? `s3:${logical}` : logical;
}

export function isMediaOriginalStorageKey(key: string, ownerId: string, assetId: string): boolean {
  return key === mediaOriginalStorageKey(ownerId, assetId) || key === mediaOriginalStorageKey(ownerId, assetId, true);
}

export function isRemoteMediaOriginalStorageKey(key: string, ownerId: string, assetId: string): boolean {
  return key === mediaOriginalStorageKey(ownerId, assetId, true);
}

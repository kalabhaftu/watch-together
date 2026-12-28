import { MEDIA_RENDITION_PROFILES, MAX_MEDIA_AUDIO_TRACKS, type MediaRenditionProfile } from './media-processing.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const MEDIA_DERIVED_PREFIX = 'media-derived/';

function identifier(value: string): string {
  const normalized = value.toLowerCase();
  if (!UUID.test(normalized)) throw new Error('MEDIA_DERIVED_IDENTIFIER_INVALID');
  return normalized;
}

export function mediaDerivedOwnerPrefix(ownerId: string): string {
  return `${MEDIA_DERIVED_PREFIX}${identifier(ownerId)}/`;
}

export function mediaDerivedAssetPrefix(ownerId: string, assetId: string): string {
  return `${mediaDerivedOwnerPrefix(ownerId)}${identifier(assetId)}/`;
}

export function mediaDerivedAttemptPrefix(ownerId: string, assetId: string, attemptId: string): string {
  return `${mediaDerivedAssetPrefix(ownerId, assetId)}${identifier(attemptId)}/`;
}

export function isMediaDerivedFileName(name: string): boolean {
  if (name === 'index.m3u8' || name === 'init.mp4' || /^segment_\d{5}\.m4s$/.test(name)) return true;
  const match = /^audio_(\d)_(?:init\.mp4|segment_\d{5}\.m4s)$|^audio_(\d)\.m3u8$/.exec(name);
  return !!match && Number(match[1] ?? match[2]) < MAX_MEDIA_AUDIO_TRACKS;
}

export function mediaRenditionObjectKey(
  ownerId: string, assetId: string, attemptId: string, profile: MediaRenditionProfile, fileName: string,
): string {
  if (!MEDIA_RENDITION_PROFILES.includes(profile) || !isMediaDerivedFileName(fileName)) {
    throw new Error('MEDIA_DERIVED_FILE_INVALID');
  }
  return `${mediaDerivedAttemptPrefix(ownerId, assetId, attemptId)}${profile}/${fileName}`;
}

export function mediaThumbnailObjectKey(ownerId: string, assetId: string, attemptId: string): string {
  return `${mediaDerivedAttemptPrefix(ownerId, assetId, attemptId)}thumbnail.jpg`;
}

export function readMediaDerivedObjectKey(key: string): {
  ownerId: string; assetId: string; attemptId: string; profile: MediaRenditionProfile | null; fileName: string;
} | null {
  if (!key.startsWith(MEDIA_DERIVED_PREFIX)) return null;
  const parts = key.slice(MEDIA_DERIVED_PREFIX.length).split('/');
  const [ownerId, assetId, attemptId, fourth, fifth] = parts;
  if (!ownerId || !assetId || !attemptId || !UUID.test(ownerId) || !UUID.test(assetId) || !UUID.test(attemptId)) return null;
  if (parts.length === 4 && fourth === 'thumbnail.jpg') return { ownerId, assetId, attemptId, profile: null, fileName: fourth };
  if (parts.length !== 5 || !fourth || !fifth || !isMediaDerivedFileName(fifth)) return null;
  const profile = MEDIA_RENDITION_PROFILES.find((value) => value === fourth);
  return profile ? { ownerId, assetId, attemptId, profile, fileName: fifth } : null;
}

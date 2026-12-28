import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import {
  MAX_MEDIA_THUMBNAIL_BYTES,
  MAX_MEDIA_RENDITION_OUTPUT_BYTES,
  MEDIA_RENDITION_PROFILES,
} from '../../../packages/contracts/media-processing.js';
import type {
  MediaProcessingRendition,
  MediaProcessingThumbnail,
  MediaProbeJobPayload,
  MediaRenditionProfile,
} from '../../../packages/contracts/media-processing.js';
import {
  audioInitName, audioPlaylistName, audioSegmentPattern, isAudioRenditionFile, validateAudioRenditionPlaylist,
} from '../../../packages/contracts/hls-audio-files.js';
import { copyBoundedMediaFile, validateThumbnailFile } from './media-thumbnail-storage.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEGMENT_PATTERN = /^segment_\d{5}\.m4s$/;
const MAX_PLAYLIST_BYTES = 1024 * 1024;

export type PreparedRenditions = {
  renditions: MediaProcessingRendition[];
  thumbnail: MediaProcessingThumbnail | null;
  totalBytes: number;
  profileNames: MediaRenditionProfile[];
};

export async function installRenditions(
  ipcRoot: string,
  storageRoot: string,
  payload: MediaProbeJobPayload,
  attemptId: string,
  renditions: readonly MediaProcessingRendition[],
  thumbnail: MediaProcessingThumbnail | null,
  outputBudgetBytes: number,
): Promise<PreparedRenditions> {
  assertUuid(payload.ownerId);
  assertUuid(payload.assetId);
  assertUuid(payload.jobId);
  assertUuid(attemptId);
  if (!Number.isSafeInteger(outputBudgetBytes) || outputBudgetBytes < 0) {
    throw new Error('MEDIA_OUTPUT_BUDGET_INVALID');
  }
  const profileNames = renditions.map((rendition) => rendition.profile);
  if (new Set(profileNames).size !== profileNames.length ||
    profileNames.some((profile, index) => index > 0 && profileOrder(profileNames[index - 1]!) >= profileOrder(profile))) {
    throw new Error('MEDIA_RENDITION_PROFILES_INVALID');
  }
  if (renditions.length === 0 && thumbnail === null) {
    await removeIfPresent(outputDirectory(ipcRoot, payload.jobId, attemptId));
    return { renditions: [], thumbnail: null, totalBytes: 0, profileNames: [] };
  }

  const sourceDirectory = outputDirectory(ipcRoot, payload.jobId, attemptId);
  await assertRealDirectory(join(ipcRoot, 'outbox'));
  const stagingRoot = join(storageRoot, '.processing-renditions');
  const stagingAttempt = join(stagingRoot, `${payload.jobId}.${attemptId}`);
  const ownerRoot = join(storageRoot, payload.ownerId);
  const renditionRoot = join(ownerRoot, 'renditions');
  const assetRoot = join(renditionRoot, payload.assetId);
  await ensureDirectory(storageRoot);
  await ensureDirectory(ownerRoot);
  await ensureDirectory(renditionRoot);
  await ensureDirectory(assetRoot);
  await ensureDirectory(stagingRoot);
  await ensureDirectory(stagingAttempt);
  await claimAssetPromotion(assetRoot, payload.jobId, attemptId);
  for (const entry of await readdir(stagingAttempt, { withFileTypes: true })) {
    if (/^\.(?:(?:144p|240p|360p|480p|720p|1080p)\.[0-9a-f-]{36}\.tmp|thumbnail\.[0-9a-f-]{36}\.tmp\.jpg)$/i.test(entry.name)) {
      await removeIfPresent(join(stagingAttempt, entry.name));
    }
  }
  assertContained(storageRoot, assetRoot);
  assertContained(storageRoot, stagingAttempt);

  const sourceExists = await exists(sourceDirectory);
  if (sourceExists) await assertRealDirectory(sourceDirectory);
  const sourceEntries = sourceExists ? await readdir(sourceDirectory, { withFileTypes: true }) : [];
  const sourceProfiles = new Set(sourceEntries
    .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink())
    .map((entry) => entry.name));
  if (sourceEntries.some((entry) => entry.isSymbolicLink() ||
    (entry.isDirectory() && !profileNames.includes(entry.name as MediaRenditionProfile)) ||
    (!entry.isDirectory() && (!entry.isFile() || entry.name !== 'thumbnail.jpg')))) {
    throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');
  }
  const sourceHasThumbnail = sourceEntries.some((entry) => entry.isFile() && entry.name === 'thumbnail.jpg');
  if (sourceHasThumbnail !== (thumbnail !== null)) throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');

  const measured: MediaProcessingRendition[] = [];
  let totalBytes = 0;
  for (const rendition of renditions) {
    const profile = rendition.profile;
    const sourceProfile = join(sourceDirectory, profile);
    const stagedProfile = join(stagingAttempt, profile);
    const promotedProfile = join(assetRoot, profile);
    if (sourceProfiles.has(profile)) {
      const sourceMeasured = await measureRendition(sourceProfile, rendition);
      if (totalBytes + sourceMeasured.totalBytes > outputBudgetBytes ||
        totalBytes + sourceMeasured.totalBytes > MAX_MEDIA_RENDITION_OUTPUT_BYTES) {
        throw new Error('MEDIA_RENDITION_OUTPUT_LIMIT');
      }
      if (!(await exists(stagedProfile))) {
        const temporaryProfile = join(stagingAttempt, `.${profile}.${randomUUID()}.tmp`);
        await mkdir(temporaryProfile, { mode: 0o700 });
        try {
          let copiedBytes = 0;
          const entries = await readdir(sourceProfile, { withFileTypes: true });
          for (const entry of entries) {
            if (!entry.isFile() || entry.isSymbolicLink() ||
              (entry.name !== 'index.m3u8' && entry.name !== 'init.mp4' && !SEGMENT_PATTERN.test(entry.name) &&
                !isAudioRenditionFile(entry.name, rendition.audioTracks ?? []))) {
              throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');
            }
            const sourcePath = join(sourceProfile, entry.name);
            const before = await lstat(sourcePath);
            if (!before.isFile() || before.isSymbolicLink() || before.size < 1 ||
              before.size > outputBudgetBytes || totalBytes + copiedBytes + before.size > outputBudgetBytes ||
              copiedBytes + before.size > MAX_MEDIA_RENDITION_OUTPUT_BYTES) {
              throw new Error('MEDIA_RENDITION_OUTPUT_LIMIT');
            }
            await copyBoundedMediaFile(
              sourcePath,
              join(temporaryProfile, entry.name),
              Math.min(
                outputBudgetBytes - totalBytes - copiedBytes,
                MAX_MEDIA_RENDITION_OUTPUT_BYTES - totalBytes - copiedBytes,
              ),
            );
            copiedBytes += before.size;
            const after = await lstat(sourcePath);
            const copied = await lstat(join(temporaryProfile, entry.name));
            if (!after.isFile() || after.isSymbolicLink() || after.dev !== before.dev || after.ino !== before.ino ||
              after.size !== before.size || !copied.isFile() || copied.isSymbolicLink() || copied.size !== before.size) {
              throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');
            }
          }
          const copiedMeasured = await measureRendition(temporaryProfile, rendition);
          if (copiedMeasured.totalBytes !== sourceMeasured.totalBytes || copiedBytes !== sourceMeasured.totalBytes) {
            throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');
          }
          await rename(temporaryProfile, stagedProfile);
        } catch (error) {
          await removeIfPresent(temporaryProfile).catch(() => undefined);
          throw error;
        }
      }
    }

    let stableProfile = stagedProfile;
    if (!(await exists(stableProfile))) {
      stableProfile = promotedProfile;
      if (!(await exists(stableProfile))) throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');
    }
    const measuredRendition = await measureRendition(stableProfile, rendition);
    measured.push(measuredRendition);
    totalBytes += measuredRendition.totalBytes;
    if (!Number.isSafeInteger(totalBytes) || totalBytes > outputBudgetBytes) {
      throw new Error('MEDIA_RENDITION_OUTPUT_LIMIT');
    }
  }
  const stagedThumbnail = join(stagingAttempt, 'thumbnail.jpg');
  const promotedThumbnail = join(assetRoot, 'thumbnail.jpg');
  if (thumbnail) {
    const sourceThumbnail = join(sourceDirectory, 'thumbnail.jpg');
    if (sourceHasThumbnail) {
      await validateThumbnailFile(sourceThumbnail, thumbnail);
      if (!(await exists(stagedThumbnail))) {
        const temporaryThumbnail = join(stagingAttempt, `.thumbnail.${randomUUID()}.tmp.jpg`);
        try {
          await copyBoundedMediaFile(
            sourceThumbnail,
            temporaryThumbnail,
            Math.min(
              outputBudgetBytes - totalBytes,
              MAX_MEDIA_THUMBNAIL_BYTES,
              MAX_MEDIA_RENDITION_OUTPUT_BYTES - totalBytes,
            ),
          );
          await validateThumbnailFile(temporaryThumbnail, thumbnail);
          await rename(temporaryThumbnail, stagedThumbnail);
        } catch (error) {
          await removeIfPresent(temporaryThumbnail).catch(() => undefined);
          throw error;
        }
      }
    }
    let stableThumbnail = stagedThumbnail;
    if (!(await exists(stableThumbnail))) {
      stableThumbnail = promotedThumbnail;
      if (!(await exists(stableThumbnail))) throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');
    }
    await validateThumbnailFile(stableThumbnail, thumbnail);
    totalBytes += thumbnail.totalBytes;
  } else if (sourceHasThumbnail) {
    throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');
  }
  if (!Number.isSafeInteger(totalBytes) || totalBytes > outputBudgetBytes || totalBytes > MAX_MEDIA_RENDITION_OUTPUT_BYTES) {
    throw new Error('MEDIA_RENDITION_OUTPUT_LIMIT');
  }
  for (const profile of profileNames) {
    const fromPath = join(stagingAttempt, profile);
    const toPath = join(assetRoot, profile);
    if (!(await exists(fromPath))) {
      await measureRendition(toPath, renditions.find((value) => value.profile === profile)!);
      continue;
    }
    if (await exists(toPath)) {
      await measureRendition(toPath, renditions.find((value) => value.profile === profile)!);
      await removeIfPresent(fromPath);
      continue;
    }
    await rename(fromPath, toPath);
  }
  if (thumbnail && await exists(stagedThumbnail)) {
    if (await exists(promotedThumbnail)) {
      await validateThumbnailFile(promotedThumbnail, thumbnail);
      await removeIfPresent(stagedThumbnail);
    } else {
      await rename(stagedThumbnail, promotedThumbnail);
    }
  }
  await removeIfPresent(stagingAttempt);
  return { renditions: measured, thumbnail, totalBytes, profileNames };
}

export async function removeInstalledRenditions(
  storageRoot: string,
  payload: MediaProbeJobPayload,
  profileNames: readonly MediaRenditionProfile[],
): Promise<void> {
  assertUuid(payload.ownerId);
  assertUuid(payload.assetId);
  const assetRoot = join(storageRoot, payload.ownerId, 'renditions', payload.assetId);
  assertContained(storageRoot, assetRoot);
  await assertRealDirectory(join(storageRoot, payload.ownerId));
  await assertRealDirectory(join(storageRoot, payload.ownerId, 'renditions'));
  for (const profile of profileNames) {
    await removeIfPresent(join(assetRoot, profile));
  }
  await removeIfPresent(assetRoot);
}

export async function cleanupRenditionAttempt(ipcRoot: string, jobId: string, attemptId: string): Promise<void> {
  await removeIfPresent(outputDirectory(ipcRoot, jobId, attemptId));
}

export async function cleanupRenditionPromotion(
  storageRoot: string,
  payload: MediaProbeJobPayload,
  attemptId: string,
  profiles: readonly MediaRenditionProfile[],
): Promise<void> {
  assertUuid(payload.ownerId);
  assertUuid(payload.assetId);
  assertUuid(payload.jobId);
  assertUuid(attemptId);
  const stagingAttempt = join(resolve(storageRoot), '.processing-renditions', `${payload.jobId}.${attemptId}`);
  assertContained(storageRoot, stagingAttempt);
  await removeIfPresent(stagingAttempt);
  const ownerRoot = join(storageRoot, payload.ownerId);
  const renditionRoot = join(ownerRoot, 'renditions');
  const assetRoot = join(renditionRoot, payload.assetId);
  if (await exists(ownerRoot)) await assertRealDirectory(ownerRoot);
  if (await exists(renditionRoot)) await assertRealDirectory(renditionRoot);
  if (await exists(assetRoot)) {
    await assertRealDirectory(assetRoot);
    await removeIfPresent(join(assetRoot, `.attempt.${attemptId}.tmp`));
    if (await ownsAssetPromotion(assetRoot, payload.jobId, attemptId)) {
      for (const profile of profiles) await removeIfPresent(join(assetRoot, profile));
      await removeIfPresent(join(assetRoot, 'thumbnail.jpg'));
      await removeIfPresent(join(assetRoot, '.processing-attempt'));
    }
  }
}

export async function clearRenditionPromotionMarker(
  storageRoot: string,
  payload: MediaProbeJobPayload,
  attemptId: string,
): Promise<void> {
  const assetRoot = join(storageRoot, payload.ownerId, 'renditions', payload.assetId);
  if (!(await exists(assetRoot))) return;
  await assertRealDirectory(assetRoot);
  if (await ownsAssetPromotion(assetRoot, payload.jobId, attemptId)) {
    await removeIfPresent(join(assetRoot, '.processing-attempt'));
  }
}

async function claimAssetPromotion(assetRoot: string, jobId: string, attemptId: string): Promise<void> {
  const markerPath = join(assetRoot, '.processing-attempt');
  const marker = `${jobId}.${attemptId}`;
  if (await ownsAssetPromotion(assetRoot, jobId, attemptId)) return;

  // Final profile paths are asset-scoped, so discard directories owned by any prior attempt
  // before this attempt may resume or create them.
  for (const entry of await readdir(assetRoot, { withFileTypes: true })) {
    if (/^\.attempt\.[0-9a-f-]{36}\.tmp$/i.test(entry.name)) {
      await removeIfPresent(join(assetRoot, entry.name));
    }
  }
  for (const profile of MEDIA_RENDITION_PROFILES) {
    await removeIfPresent(join(assetRoot, profile));
  }
  await removeIfPresent(join(assetRoot, 'thumbnail.jpg'));
  await removeIfPresent(markerPath);
  const temporary = join(assetRoot, `.attempt.${attemptId}.tmp`);
  await writeFile(temporary, marker, { flag: 'wx', mode: 0o600 });
  await rename(temporary, markerPath);
}

async function ownsAssetPromotion(assetRoot: string, jobId: string, attemptId: string): Promise<boolean> {
  const markerPath = join(assetRoot, '.processing-attempt');
  let before;
  try {
    before = await lstat(markerPath);
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
  if (!before.isFile() || before.isSymbolicLink() || before.size > 128) {
    throw new Error('MEDIA_RENDITION_PROMOTION_MARKER_INVALID');
  }
  const handle = await open(markerPath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.dev !== before.dev || info.ino !== before.ino || info.size !== before.size) {
      throw new Error('MEDIA_RENDITION_PROMOTION_MARKER_INVALID');
    }
    return (await handle.readFile('utf8')) === `${jobId}.${attemptId}`;
  } finally {
    await handle.close();
  }
}

async function measureRendition(
  profileDirectory: string,
  expected: MediaProcessingRendition,
): Promise<MediaProcessingRendition> {
  await assertRealDirectory(profileDirectory);
  const entries = await readdir(profileDirectory, { withFileTypes: true });
  const files = new Set<string>();
  let segmentCount = 0;
  let totalBytes = 0;
  for (const entry of entries) {
    if (!entry.isFile() || entry.isSymbolicLink() ||
      (entry.name !== 'index.m3u8' && entry.name !== 'init.mp4' && !SEGMENT_PATTERN.test(entry.name) &&
        !isAudioRenditionFile(entry.name, expected.audioTracks ?? []))) {
      throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');
    }
    if (files.has(entry.name)) throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');
    files.add(entry.name);
    const info = await lstat(join(profileDirectory, entry.name));
    if (!info.isFile() || info.isSymbolicLink() || info.size < 1) throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');
    totalBytes += info.size;
    if (!Number.isSafeInteger(totalBytes)) throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');
    if (SEGMENT_PATTERN.test(entry.name)) segmentCount += 1;
  }
  const expectedAudioFiles = (expected.audioTracks ?? []).reduce((count, track) => count + track.segmentCount + 2, 0);
  if (entries.length !== expected.segmentCount + 2 + expectedAudioFiles || segmentCount !== expected.segmentCount ||
    !files.has('index.m3u8') || !files.has('init.mp4') || totalBytes !== expected.totalBytes) {
    throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');
  }

  const playlist = await readBoundedPlaylist(join(profileDirectory, 'index.m3u8'));
  validatePlaylist(playlist, files, segmentCount);
  for (const track of expected.audioTracks ?? []) {
    if (!files.has(audioPlaylistName(track.id)) || !files.has(audioInitName(track.id)) ||
      [...files].filter((file) => audioSegmentPattern(track.id).test(file)).length !== track.segmentCount) {
      throw new Error('MEDIA_RENDITION_OUTPUT_INVALID');
    }
    const audioPlaylist = await readBoundedPlaylist(join(profileDirectory, audioPlaylistName(track.id)));
    if (!validateAudioRenditionPlaylist(audioPlaylist, track, files)) throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
  }
  return { ...expected, totalBytes };
}

async function readBoundedPlaylist(playlistPath: string): Promise<string> {
  const handle = await open(playlistPath, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size < 1 || info.size > MAX_PLAYLIST_BYTES) {
      throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
    }
    const buffer = Buffer.alloc(MAX_PLAYLIST_BYTES + 1);
    const { bytesRead } = await handle.read(buffer, 0, buffer.byteLength, 0);
    if (bytesRead > MAX_PLAYLIST_BYTES) throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
    return buffer.subarray(0, bytesRead).toString('utf8');
  } finally {
    await handle.close();
  }
}

function validatePlaylist(playlist: string, files: Set<string>, segmentCount: number): void {
  const lines = playlist.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const segments = lines.filter((line) => !line.startsWith('#'));
  if (!lines.includes('#EXTM3U') || !lines.includes('#EXT-X-ENDLIST') ||
    segments.length !== segmentCount || segments.some((name) => !SEGMENT_PATTERN.test(name) || !files.has(name)) ||
    !lines.some((line) => line === '#EXT-X-MAP:URI="init.mp4"' || line === '#EXT-X-MAP:URI=init.mp4')) {
    throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
  }
  for (const line of lines) {
    if (/\bURI\s*=/i.test(line) &&
      line !== '#EXT-X-MAP:URI="init.mp4"' && line !== '#EXT-X-MAP:URI=init.mp4') {
      throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
    }
    if (/^#EXT-X-(?:KEY|SESSION-KEY|DEFINE|SESSION-DATA)\b/i.test(line)) {
      throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
    }
  }
}

function outputDirectory(ipcRoot: string, jobId: string, attemptId: string): string {
  assertUuid(jobId);
  assertUuid(attemptId);
  return join(ipcRoot, 'outbox', `renditions.${jobId}.${attemptId}`);
}

function assertUuid(value: string): void {
  if (!UUID_PATTERN.test(value)) throw new Error('MEDIA_RENDITION_IDENTIFIER_INVALID');
}

function profileOrder(profile: MediaRenditionProfile): number {
  return Number(profile.slice(0, -1));
}

async function ensureDirectory(path: string): Promise<void> {
  await mkdir(path, { recursive: true, mode: 0o700 });
  const info = await lstat(path);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('MEDIA_STORAGE_DIRECTORY_INVALID');
}

async function assertRealDirectory(path: string): Promise<void> {
  const info = await lstat(path);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('MEDIA_RENDITION_DIRECTORY_INVALID');
}

async function removeIfPresent(path: string): Promise<void> {
  try {
    await lstat(path);
  } catch (error) {
    if (isMissing(error)) return;
    throw error;
  }
  await rm(path, { recursive: true, force: true });
}

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
}

function assertContained(root: string, candidate: string): void {
  const relativePath = relative(resolve(root), resolve(candidate));
  if (!relativePath || relativePath === '..' || relativePath.startsWith(`..${sep}`) ||
    isAbsolute(relativePath)) {
    throw new Error('MEDIA_RENDITION_PATH_INVALID');
  }
}

function isMissing(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}

import { BadRequestException, ConflictException } from '@nestjs/common';
import { youtubeVideoIdFromUrl } from '../../../../packages/contracts/youtube-playback.js';
import { MAX_PLAYBACK_POSITION_MS } from '../../../../packages/contracts/room-playback-completion.js';
import { readMagnetSource } from '../../../../packages/contracts/magnet-source.js';

export const MAX_REVISION = 2_147_483_646;
export const MAX_QUEUE_LENGTH = 100;
export const MAX_POSITION_MS = MAX_PLAYBACK_POSITION_MS;
export const MIN_PLAYBACK_RATE = 0.25;
export const MAX_PLAYBACK_RATE = 2;

const MAX_SOURCE_URL_BYTES = 2_048;
const MAX_TITLE_BYTES = 480;
const TMDB_CATALOG_HOSTS = ['themoviedb.org', 'tmdb.org'];

export function normalizeRoomId(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new BadRequestException('Room identifier is invalid.');
  }
  return value.toLowerCase();
}

export function validateSourceUrl(value: string): string {
  if (Buffer.byteLength(value, 'utf8') > MAX_SOURCE_URL_BYTES || /[\u0000-\u001f\u007f]/.test(value)) {
    throw new BadRequestException('Source URL is invalid.');
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new BadRequestException('Source URL must be an absolute HTTPS URL.');
  }

  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const allowedProtocol = url.protocol === 'https:' ||
    (process.env.NODE_ENV === 'development' && localHost && url.protocol === 'http:');
  if (!allowedProtocol || !url.hostname || url.username || url.password) {
    throw new BadRequestException('Source URL must use HTTPS. Local HTTP URLs are allowed only in development.');
  }
  return url.toString();
}

export function validatePlayableSourceUrl(value: string): string {
  const magnet = readMagnetSource(value);
  if (magnet) return magnet;
  const canonicalUrl = validateSourceUrl(value);
  if (isTmdbCatalogPageUrl(canonicalUrl)) {
    throw new BadRequestException('Movie and TV catalog pages are metadata links and cannot be played in a room.');
  }
  return canonicalUrl;
}

export function isTmdbCatalogPageUrl(value: string): boolean {
  let hostname: string;
  try {
    hostname = new URL(value).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return false;
  }
  return TMDB_CATALOG_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`));
}

export function cleanTitle(value: string | undefined, url: URL): string {
  let title = value?.replace(/[\u0000-\u001f\u007f]/g, '').trim() ?? '';
  if (!title) {
    if (url.protocol === 'magnet:') return 'Torrent video';
    const videoId = youtubeVideoIdFromUrl(url.toString());
    if (videoId) return `YouTube ${videoId}`;
    const finalPathPart = url.pathname.split('/').filter(Boolean).at(-1) ?? '';
    try {
      title = decodeURIComponent(finalPathPart).replace(/\.[a-z0-9]{1,8}$/i, '').replace(/[-_]+/g, ' ').trim();
    } catch {
      title = '';
    }
    if (!title) title = url.hostname;
  }
  if (Array.from(title).length > 120 || Buffer.byteLength(title, 'utf8') > MAX_TITLE_BYTES) {
    throw new BadRequestException('Title must not exceed 120 characters.');
  }
  return title;
}

export function cleanLocalMediaTitle(value: string): string {
  const title = value.replace(/[\u0000-\u001f\u007f]/g, '').trim() || 'Local video';
  if (Array.from(title).length > 120 || Buffer.byteLength(title, 'utf8') > MAX_TITLE_BYTES) {
    throw new BadRequestException('Title must not exceed 120 characters.');
  }
  return title;
}

export function validateRevision(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_REVISION) {
    throw new BadRequestException('expectedRevision must be a non-negative integer.');
  }
}

export function nextRevision(currentRevision: number): number {
  if (currentRevision >= MAX_REVISION) {
    throw new ConflictException({ code: 'REVISION_LIMIT_REACHED', message: 'This room needs a new playback session.' });
  }
  return currentRevision + 1;
}

export function assertExpectedRevision(expected: number, actual: number): void {
  validateRevision(expected);
  if (expected !== actual) {
    throw new ConflictException({
      code: 'REVISION_CONFLICT',
      message: 'Playback changed. Refresh the room and try again.',
      currentRevision: actual,
    });
  }
}

export function assertExpectedQueueRevision(expected: number, actual: number): void {
  validateRevision(expected);
  if (expected !== actual) {
    throw new ConflictException({
      code: 'QUEUE_REVISION_CONFLICT',
      message: 'The queue changed. Refresh it and try again.',
      currentRevision: actual,
    });
  }
}

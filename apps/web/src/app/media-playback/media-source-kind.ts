import { isHlsMediaSourceUrl } from '../../../../../packages/contracts/hls-playback';
import { isDashMediaSourceUrl } from '../../../../../packages/contracts/dash-playback';

const DIRECT_MEDIA_EXTENSIONS = new Set([
  'mp4',
  'm4v',
  'webm',
  'ogv',
  'ogg',
  'mov',
  'mkv',
  'avi',
  'mpg',
  'mpeg',
  '3gp',
  'ts',
  'mp3',
  'm4a',
  'aac',
  'flac',
  'wav',
  'opus',
  'oga',
]);

const EMBED_PATH_SEGMENTS = new Set(['embed', 'embedded', 'embed-player', 'iframe', 'player']);
const EMBED_QUERY_KEYS = ['embed', 'embedurl', 'player', 'iframe'];

export function isDirectMediaFileUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const lastSegment = url.pathname.split('/').filter(Boolean).at(-1)?.toLowerCase() ?? '';
    const dot = lastSegment.lastIndexOf('.');
    return dot !== -1 && DIRECT_MEDIA_EXTENSIONS.has(lastSegment.slice(dot + 1));
  } catch {
    return false;
  }
}

export function isLikelyEmbedUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;

  const host = url.hostname.toLowerCase();
  if (host === 'player.vimeo.com' || host === 'player.dailymotion.com') return true;

  const segments = url.pathname.toLowerCase().split('/').filter(Boolean);
  if (segments.some((segment) => EMBED_PATH_SEGMENTS.has(segment) || segment.startsWith('embed-') || segment.startsWith('embed_'))) {
    return true;
  }
  return EMBED_QUERY_KEYS.some((key) => url.searchParams.has(key));
}

export function shouldRenderUrlAsEmbedFrame(value: string): boolean {
  return !isHlsMediaSourceUrl(value) && !isDashMediaSourceUrl(value) && !isDirectMediaFileUrl(value) && isLikelyEmbedUrl(value);
}

export function canFallbackFromVideoToEmbedFrame(value: string): boolean {
  return !isHlsMediaSourceUrl(value) && !isDashMediaSourceUrl(value) && !isDirectMediaFileUrl(value);
}

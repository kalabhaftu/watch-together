const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export type YouTubeEmbedEligibility =
  | { status: 'allowed' }
  | { status: 'blocked'; reason: 'made-for-kids' | 'embedding-disabled' | 'video-unavailable' }
  | { status: 'unavailable'; reason: 'not-configured' | 'provider-error' };

export function isYouTubeVideoId(value: unknown): value is string {
  return typeof value === 'string' && VIDEO_ID_PATTERN.test(value);
}

export function youtubeWatchUrlFromVideoId(value: unknown): string | null {
  return isYouTubeVideoId(value) ? `https://www.youtube.com/watch?v=${encodeURIComponent(value)}` : null;
}

export function youtubeVideoIdFromUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2_048) return null;

  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;

    const host = url.hostname.toLowerCase();
    const parts = url.pathname.split('/').filter(Boolean);
    let id: string | null = null;

    if (host === 'youtu.be' && parts.length === 1) {
      id = parts[0] ?? null;
    } else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(host)) {
      if (url.pathname === '/watch') {
        id = url.searchParams.get('v');
      } else if (parts.length === 2 && ['embed', 'shorts', 'live'].includes(parts[0] ?? '')) {
        id = parts[1] ?? null;
      }
    }

    return isYouTubeVideoId(id) ? id : null;
  } catch {
    return null;
  }
}

export function readYouTubeEmbedEligibility(value: unknown): YouTubeEmbedEligibility | null {
  if (typeof value !== 'object' || value === null || !('status' in value)) return null;
  const candidate = value as Record<string, unknown>;

  if (candidate.status === 'allowed') return { status: 'allowed' };
  if (candidate.status === 'blocked' && (
    candidate.reason === 'made-for-kids' ||
    candidate.reason === 'embedding-disabled' ||
    candidate.reason === 'video-unavailable'
  )) {
    return { status: 'blocked', reason: candidate.reason };
  }
  if (candidate.status === 'unavailable' && (
    candidate.reason === 'not-configured' || candidate.reason === 'provider-error'
  )) {
    return { status: 'unavailable', reason: candidate.reason };
  }
  return null;
}

import { discardYouTubeResponse, readYouTubeResponse } from './youtube-response.js';
import { readYouTubeVideoEligibility } from './youtube-video-eligibility.js';
import { isYouTubeVideoId } from '../../../../packages/contracts/youtube-playback.js';

/** Check search results in one videos.list request before offering them for playback. */
export async function readEmbeddableSearchIds(videoIds: string[], apiKey: string): Promise<Set<string> | null> {
  if (!videoIds.length) return new Set();
  const url = new URL('https://youtube.googleapis.com/youtube/v3/videos');
  url.searchParams.set('part', 'status');
  url.searchParams.set('id', videoIds.join(','));
  url.searchParams.set('fields', 'items(id,status(embeddable,madeForKids))');
  url.searchParams.set('key', apiKey);
  try {
    const response = await fetch(url, {
      method: 'GET', headers: { accept: 'application/json' }, cache: 'no-store',
      redirect: 'error', signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) {
      await discardYouTubeResponse(response);
      return null;
    }
    const payload = await readYouTubeResponse(response, 32 * 1024);
    if (!payload || !Array.isArray(payload.items)) return null;
    const requested = new Set(videoIds);
    const allowed = new Set<string>();
    for (const item of payload.items) {
      if (typeof item !== 'object' || item === null || !isYouTubeVideoId(item.id) || !requested.has(item.id)) continue;
      if (readYouTubeVideoEligibility(item.status).status === 'allowed') allowed.add(item.id);
    }
    return allowed;
  } catch {
    return null;
  }
}

import type { YouTubeEmbedEligibility } from '../../../../packages/contracts/youtube-playback.js';

export function readYouTubeVideoEligibility(status: unknown): YouTubeEmbedEligibility {
  if (typeof status !== 'object' || status === null || Array.isArray(status)) {
    return { status: 'unavailable', reason: 'provider-error' };
  }
  const fields = status as Record<string, unknown>;
  if (fields.madeForKids === true) return { status: 'blocked', reason: 'made-for-kids' };
  if (fields.madeForKids !== false || typeof fields.embeddable !== 'boolean') {
    return { status: 'unavailable', reason: 'provider-error' };
  }
  return fields.embeddable
    ? { status: 'allowed' }
    : { status: 'blocked', reason: 'embedding-disabled' };
}

import { youtubeDiscovery } from '../../../../../../packages/media-catalog/youtube-discovery';
import { MAX_YOUTUBE_SEARCH_RESULTS, type YouTubeSearchResponse } from '../../../../../../packages/contracts/youtube-search';

export function searchCuratedYouTube(query: string): Extract<YouTubeSearchResponse, { status: 'available' }> {
  const words = query.toLocaleLowerCase().trim().split(/\s+/u).filter(Boolean);
  const items = youtubeDiscovery.filter(video => {
    const text = `${video.title} ${video.channelTitle} ${video.topic}`.toLocaleLowerCase();
    return words.length > 0 && words.every(word => text.includes(word));
  }).slice(0, MAX_YOUTUBE_SEARCH_RESULTS).map(({ videoId, title, channelTitle }) => ({ videoId, title, channelTitle }));
  return { status: 'available', items };
}

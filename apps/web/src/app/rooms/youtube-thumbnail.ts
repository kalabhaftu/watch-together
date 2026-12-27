export function youtubeThumbnailUrl(videoId: string): string {
  return `/api/media-catalog/youtube-thumbnail/${encodeURIComponent(videoId)}`;
}

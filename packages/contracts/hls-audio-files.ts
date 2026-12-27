import type { MediaProcessingAudioTrack } from './media-processing.js';

export function audioPlaylistName(id: number): string { return `audio_${id}.m3u8`; }
export function audioInitName(id: number): string { return `audio_${id}_init.mp4`; }
const AUDIO_SEGMENT_PATTERNS = [0, 1, 2, 3].map((id) =>
  new RegExp(`^audio_${id}_segment_\\d{5}\\.m4s$`));
export function audioSegmentPattern(id: number): RegExp { return AUDIO_SEGMENT_PATTERNS[id] ?? /$a/; }

export function isAudioRenditionFile(name: string, tracks: readonly Pick<MediaProcessingAudioTrack, 'id'>[]): boolean {
  return tracks.some(({ id }) => Number.isInteger(id) && id >= 0 && id < AUDIO_SEGMENT_PATTERNS.length &&
    (name === audioPlaylistName(id) || name === audioInitName(id) || audioSegmentPattern(id).test(name)));
}

// Validate every URI and segment count before publishing a generated audio playlist.
export function validateAudioRenditionPlaylist(playlist: string, track: MediaProcessingAudioTrack, files?: ReadonlySet<string>): boolean {
  const lines = playlist.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const map = `#EXT-X-MAP:URI="${audioInitName(track.id)}"`;
  const pattern = audioSegmentPattern(track.id);
  if (lines[0] !== '#EXTM3U' || lines.at(-1) !== '#EXT-X-ENDLIST' ||
    (files && !files.has(audioInitName(track.id)))) return false;
  let hasMap = false;
  let segmentPending = false;
  const segments = new Set<string>();
  for (const line of lines.slice(1, -1)) {
    if (line === map) {
      if (hasMap || segmentPending || segments.size) return false;
      hasMap = true;
    } else if (/^#EXTINF:\d{1,4}(?:\.\d{1,6})?,?$/.test(line)) {
      if (!hasMap || segmentPending) return false;
      segmentPending = true;
    } else if (pattern.test(line)) {
      if (!segmentPending || segments.has(line) || (files && !files.has(line))) return false;
      segments.add(line);
      segmentPending = false;
    } else if (!/^#EXT-X-(?:VERSION|TARGETDURATION|MEDIA-SEQUENCE):\d{1,6}$/.test(line) &&
      line !== '#EXT-X-PLAYLIST-TYPE:VOD' && line !== '#EXT-X-INDEPENDENT-SEGMENTS') return false;
  }
  return hasMap && !segmentPending && segments.size === track.segmentCount;
}

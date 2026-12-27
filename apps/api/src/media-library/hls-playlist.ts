import type { MediaProcessingRendition } from '../../../../packages/contracts/media-processing.js';
import { audioInitName, audioPlaylistName, audioSegmentPattern } from '../../../../packages/contracts/hls-audio-files.js';
import { parseHlsFileName } from './hls-file-policy.js';

const SEGMENT_NAME_PATTERN = /^segment_\d{5}\.m4s$/;
const TARGET_DURATION_SECONDS = 6;

export function buildHlsMasterPlaylist(renditions: readonly MediaProcessingRendition[]): string {
  const lines = ['#EXTM3U', '#EXT-X-VERSION:7', '#EXT-X-INDEPENDENT-SEGMENTS'];
  const ordered = [...renditions].sort((left, right) => left.height - right.height);
  const audio = ordered.find((rendition) => rendition.audioTracks);
  for (const track of audio?.audioTracks ?? []) {
    const name = `${track.name ?? track.language ?? 'Audio'} (${track.id + 1})`;
    const language = track.language ? `,LANGUAGE="${track.language}"` : '';
    lines.push(`#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="${name}"${language},DEFAULT=${track.id === 0 ? 'YES' : 'NO'},AUTOSELECT=YES,URI="${audio!.profile}/${audioPlaylistName(track.id)}"`);
  }
  for (const rendition of ordered) {
    const averageBitrate = rendition.videoBitrateBps + (rendition.audioBitrateBps ?? 0);
    const peakBitrate = Math.ceil(averageBitrate * 1.15);
    lines.push(
      `#EXT-X-STREAM-INF:BANDWIDTH=${peakBitrate},AVERAGE-BANDWIDTH=${averageBitrate},RESOLUTION=${rendition.width}x${rendition.height}${audio ? ',AUDIO="audio"' : ''}`,
      `${rendition.profile}/index.m3u8`,
    );
  }
  return `${lines.join('\n')}\n`;
}

export function validateHlsVariantPlaylist(value: string, expectedSegmentCount: number, audioTrackId?: number): string {
  if (value.length > 1024 * 1024 || !Number.isSafeInteger(expectedSegmentCount) ||
    expectedSegmentCount < 1 || expectedSegmentCount > 14_400) {
    throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
  }
  const lines = value.replace(/\r/g, '').split('\n').map((line) => line.trim()).filter(Boolean);
  if (lines[0] !== '#EXTM3U' || lines.at(-1) !== '#EXT-X-ENDLIST') {
    throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
  }

  let segmentCount = 0;
  let extensionPending = false;
  let mapCount = 0;
  const segments = new Set<string>();
  const initName = audioTrackId === undefined ? 'init.mp4' : audioInitName(audioTrackId);
  const segmentPattern = audioTrackId === undefined ? SEGMENT_NAME_PATTERN : audioSegmentPattern(audioTrackId);
  for (const line of lines.slice(1)) {
    if (line === `#EXT-X-MAP:URI="${initName}"`) {
      if (mapCount > 0 || extensionPending) throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
      mapCount += 1;
      continue;
    }
    if (line === '#EXT-X-ENDLIST') {
      if (extensionPending) throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
      continue;
    }
    if (/^#EXT-X-VERSION:[1-9]\d{0,2}$/.test(line) ||
      /^#EXT-X-TARGETDURATION:[1-9]\d{0,2}$/.test(line) ||
      line === '#EXT-X-MEDIA-SEQUENCE:0' ||
      line === '#EXT-X-PLAYLIST-TYPE:VOD' ||
      line === '#EXT-X-INDEPENDENT-SEGMENTS') continue;
    if (/^#EXTINF:(?:\d{1,3})(?:\.\d{1,6})?,?$/.test(line)) {
      if (extensionPending) throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
      extensionPending = true;
      continue;
    }
    if (segmentPattern.test(line)) {
      if (!extensionPending || segmentCount >= expectedSegmentCount || segments.has(line)) {
        throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
      }
      segmentCount += 1;
      segments.add(line);
      extensionPending = false;
      continue;
    }
    throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
  }

  if (mapCount !== 1 || extensionPending || segmentCount !== expectedSegmentCount) {
    throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
  }
  return `${lines.join('\n')}\n`;
}

export function hlsContentType(fileName: string): string {
  if (fileName === 'master.m3u8') return 'application/vnd.apple.mpegurl; charset=utf-8';
  const file = parseHlsFileName(fileName);
  if (file?.kind === 'video-playlist' || file?.kind === 'audio-playlist') return 'application/vnd.apple.mpegurl; charset=utf-8';
  if (file?.kind === 'audio-init' || file?.kind === 'audio-segment') return 'audio/mp4';
  if (file?.kind === 'video-init' || file?.kind === 'video-segment') return 'video/mp4';
  throw new Error('MEDIA_RENDITION_FILE_INVALID');
}

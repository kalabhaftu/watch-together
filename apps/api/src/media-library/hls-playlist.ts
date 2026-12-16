import type { MediaProcessingRendition } from '../../../../packages/contracts/media-processing.js';

const SEGMENT_NAME_PATTERN = /^segment_\d{5}\.m4s$/;
const TARGET_DURATION_SECONDS = 6;

export function buildHlsMasterPlaylist(renditions: readonly MediaProcessingRendition[]): string {
  const lines = ['#EXTM3U', '#EXT-X-VERSION:7', '#EXT-X-INDEPENDENT-SEGMENTS'];
  for (const rendition of [...renditions].sort((left, right) => left.height - right.height)) {
    const averageBitrate = rendition.videoBitrateBps + (rendition.audioBitrateBps ?? 0);
    const peakBitrate = Math.ceil(averageBitrate * 1.15);
    lines.push(
      `#EXT-X-STREAM-INF:BANDWIDTH=${peakBitrate},AVERAGE-BANDWIDTH=${averageBitrate},RESOLUTION=${rendition.width}x${rendition.height}`,
      `${rendition.profile}/index.m3u8`,
    );
  }
  return `${lines.join('\n')}\n`;
}

export function validateHlsVariantPlaylist(value: string, expectedSegmentCount: number): string {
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
  for (const line of lines.slice(1)) {
    if (line === '#EXT-X-MAP:URI="init.mp4"') {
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
    if (SEGMENT_NAME_PATTERN.test(line)) {
      if (!extensionPending || segmentCount >= expectedSegmentCount) {
        throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
      }
      segmentCount += 1;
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
  if (fileName === 'index.m3u8' || fileName === 'master.m3u8') return 'application/vnd.apple.mpegurl; charset=utf-8';
  if (fileName === 'init.mp4' || SEGMENT_NAME_PATTERN.test(fileName)) return 'video/mp4';
  throw new Error('MEDIA_RENDITION_FILE_INVALID');
}

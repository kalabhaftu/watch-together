import {
  MAX_MEDIA_AUDIO_TRACKS,
  type MediaProcessingAudioTrack,
  type MediaProcessingRendition,
} from '../../../../packages/contracts/media-processing.js';

type HlsFile =
  | { kind: 'video-playlist' | 'video-init' | 'video-segment'; index?: number }
  | { kind: 'audio-playlist' | 'audio-init' | 'audio-segment'; trackId: number; index?: number };

export function parseHlsFileName(name: string): HlsFile | null {
  if (name === 'index.m3u8') return { kind: 'video-playlist' };
  if (name === 'init.mp4') return { kind: 'video-init' };
  const video = /^segment_(\d{5})\.m4s$/.exec(name);
  if (video) return { kind: 'video-segment', index: Number(video[1]) };
  const audio = /^audio_(\d)_(init\.mp4|segment_(\d{5})\.m4s)$/.exec(name);
  const playlist = /^audio_(\d)\.m3u8$/.exec(name);
  const id = audio ? Number(audio[1]) : playlist ? Number(playlist[1]) : -1;
  if (id < 0 || id >= MAX_MEDIA_AUDIO_TRACKS) return null;
  if (playlist) return { kind: 'audio-playlist', trackId: id };
  if (audio?.[2] === 'init.mp4') return { kind: 'audio-init', trackId: id };
  if (audio) return { kind: 'audio-segment', trackId: id, index: Number(audio[3]) };
  return null;
}

export function authorizedHlsFile(rendition: MediaProcessingRendition, name: string): HlsFile | null {
  const file = parseHlsFileName(name);
  if (!file) return null;
  if (!('trackId' in file)) {
    return file.kind !== 'video-segment' || (file.index !== undefined && file.index < rendition.segmentCount)
      ? file : null;
  }
  const track: MediaProcessingAudioTrack | undefined = rendition.audioTracks?.find((item) => item.id === file.trackId);
  if (!track || (file.kind === 'audio-segment' && (file.index === undefined || file.index >= track.segmentCount))) return null;
  return file;
}

export function isHlsPlaylist(file: HlsFile): boolean {
  return file.kind === 'video-playlist' || file.kind === 'audio-playlist';
}

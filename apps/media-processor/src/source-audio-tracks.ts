import { MAX_MEDIA_AUDIO_TRACKS } from '../../../packages/contracts/media-processing.ts';

type ProbeStream = { codec_type?: string; codec_name?: string; tags?: Record<string, unknown> };
export type SourceAudioTrack = { id: number; ordinal: number; language: string | null; name: string | null };

// FFmpeg's 0:a:N selector uses the audio ordinal, independent of other streams.
export function readSourceAudioTracks(streams: readonly ProbeStream[]): SourceAudioTrack[] {
  const audio = streams.filter((stream) => stream?.codec_type === 'audio');
  if (audio.length === 0) return [];
  return audio.slice(0, MAX_MEDIA_AUDIO_TRACKS).map((stream, ordinal) => {
    const tags = Object.fromEntries(Object.entries(stream.tags ?? {}).map(([key, value]) => [key.toLowerCase(), value]));
    const rawLanguage = typeof tags.language === 'string' ? tags.language.trim() : '';
    const language = /^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})?$/.test(rawLanguage) ? rawLanguage : null;
    const rawName = typeof tags.title === 'string' ? tags.title : '';
    const name = rawName.replace(/[^A-Za-z0-9 ._()-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 64) || null;
    return { id: ordinal, ordinal, language, name };
  });
}

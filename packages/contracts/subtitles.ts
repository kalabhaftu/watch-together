import {
  MAX_SHARED_SUBTITLE_BYTES,
  MAX_SHARED_SUBTITLES_PER_ASSET,
} from './media-library';

const SUBTITLE_CUE_RANGE = /(?:^|\n)(?:\d+\s*\n)?(?:\d{2,}:)?\d{2}:\d{2}[.,]\d{3}\s+-->\s+(?:\d{2,}:)?\d{2}:\d{2}[.,]\d{3}(?:\s+.*)?(?:\n|$)/m;

export const MAX_SUBTITLE_FILE_BYTES = 5 * 1024 * 1024;

export type SharedSubtitleTrack = {
  id: string;
  language: string;
  label: string;
  sizeBytes: number;
  createdAt: string;
};

export type SharedSubtitleInput = {
  language: string;
  label: string;
  content: string;
};

export type SubtitleFontSize = 'small' | 'medium' | 'large';
export type SubtitleAppearance = 'standard' | 'high-contrast';

export function convertSubtitleToWebVtt(fileName: string, input: string): string {
  const extension = fileName.trim().toLowerCase().split('.').pop();
  if (extension !== 'srt' && extension !== 'vtt') {
    throw new Error('Choose an .srt or .vtt subtitle file.');
  }

  const normalized = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  const webVtt = extension === 'srt'
    ? `WEBVTT\n\n${normalized.replace(/(\d{2,}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')}`
    : normalized;

  if (extension === 'vtt' && !/^WEBVTT(?:[ \t].*)?(?:\n|$)/.test(webVtt)) {
    throw new Error('This VTT file is missing its WEBVTT header.');
  }
  if (!SUBTITLE_CUE_RANGE.test(webVtt)) {
    throw new Error('This subtitle file does not contain a readable cue.');
  }

  return webVtt;
}

export function readSharedSubtitleLanguage(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 35 || !/^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,4}$/i.test(value)) return null;
  return value.toLowerCase();
}

function readCueTimestamp(value: string): number | null {
  const match = /^(?:(\d{2,}):)?(\d{2}):(\d{2})\.(\d{3})$/.exec(value);
  if (!match) return null;
  const hours = match[1] ? Number(match[1]) : 0;
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const millis = Number(match[4]);
  if (minutes > 59 || seconds > 59 || hours > 9_999) return null;
  return (((hours * 60 + minutes) * 60 + seconds) * 1_000) + millis;
}

/** Accepts a deliberately small, text-only WebVTT subset for persisted room subtitles. */
export function readSafeSharedWebVtt(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const content = value.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trimEnd();
  if (!content || new TextEncoder().encode(content).byteLength > MAX_SHARED_SUBTITLE_BYTES ||
    !/^WEBVTT(?:[ \t][^\n]*)?\n\n/.test(content) ||
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(content)) return null;

  const lines = content.split('\n');
  let index = 2;
  let cueCount = 0;
  while (index < lines.length) {
    while (index < lines.length && lines[index] === '') index += 1;
    if (index >= lines.length) break;

    let timingLine = lines[index]!;
    if (!timingLine.includes('-->')) {
      if (timingLine.length > 160 || timingLine.includes('<') || timingLine.includes('>') || timingLine.includes('-->')) return null;
      index += 1;
      timingLine = lines[index] ?? '';
    }

    const timing = /^(\S+)\s+-->\s+(\S+)(?:\s+([A-Za-z0-9_.,:% -]{1,200}))?$/.exec(timingLine);
    if (!timing) return null;
    const start = readCueTimestamp(timing[1]!);
    const end = readCueTimestamp(timing[2]!);
    if (start === null || end === null || end <= start) return null;
    if (timing[3] && timing[3].length > 200) return null;
    index += 1;

    let hasPayload = false;
    while (index < lines.length && lines[index] !== '') {
      const line = lines[index]!;
      if (line.includes('<') || line.includes('>') || line.length > 4_096) return null;
      hasPayload ||= line.trim().length > 0;
      index += 1;
    }
    if (!hasPayload || ++cueCount > 20_000) return null;
  }

  return cueCount > 0 ? `${content}\n` : null;
}

export function readSharedSubtitleInput(value: unknown): SharedSubtitleInput | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).length !== 3 || !Object.hasOwn(input, 'language') || !Object.hasOwn(input, 'label') ||
    !Object.hasOwn(input, 'content')) return null;
  const language = readSharedSubtitleLanguage(input.language);
  const label = typeof input.label === 'string' ? input.label.trim() : '';
  const content = readSafeSharedWebVtt(input.content);
  if (!language || !label || label.length > 64 || /[\u0000-\u001F\u007F]/u.test(label) || !content) return null;
  return { language, label, content };
}

export function readSharedSubtitleTracksResponse(value: unknown): { items: SharedSubtitleTrack[] } | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const response = value as Record<string, unknown>;
  if (Object.keys(response).length !== 1 || !Object.hasOwn(response, 'items') || !Array.isArray(response.items) ||
    response.items.length > MAX_SHARED_SUBTITLES_PER_ASSET) return null;
  const ids = new Set<string>();
  const languages = new Set<string>();
  const items: SharedSubtitleTrack[] = [];
  for (const item of response.items) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return null;
    const track = item as Record<string, unknown>;
    if (Object.keys(track).length !== 5 || !Object.hasOwn(track, 'id') || !Object.hasOwn(track, 'language') ||
      !Object.hasOwn(track, 'label') || !Object.hasOwn(track, 'sizeBytes') || !Object.hasOwn(track, 'createdAt') ||
      typeof track.id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(track.id)) return null;
    const language = readSharedSubtitleLanguage(track.language);
    if (!language || typeof track.label !== 'string' || track.label.length < 1 || track.label.length > 64 ||
      /[\u0000-\u001F\u007F]/u.test(track.label) || !Number.isSafeInteger(track.sizeBytes) ||
      (track.sizeBytes as number) < 1 || (track.sizeBytes as number) > MAX_SHARED_SUBTITLE_BYTES ||
      typeof track.createdAt !== 'string' || track.createdAt.length > 40 || !Number.isFinite(Date.parse(track.createdAt)) ||
      ids.has(track.id.toLowerCase()) || languages.has(language)) return null;
    ids.add(track.id.toLowerCase());
    languages.add(language);
    items.push({
      id: track.id.toLowerCase(),
      language,
      label: track.label,
      sizeBytes: track.sizeBytes as number,
      createdAt: track.createdAt,
    });
  }
  return { items };
}

export function readSharedSubtitleTrackResponse(value: unknown): { item: SharedSubtitleTrack } | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const response = value as Record<string, unknown>;
  if (Object.keys(response).length !== 1 || !Object.hasOwn(response, 'item')) return null;
  const parsed = readSharedSubtitleTracksResponse({ items: [response.item] });
  const item = parsed?.items[0];
  return item ? { item } : null;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function mediaLibrarySubtitleTrackPath(assetId: string, subtitleId: string): string {
  if (!UUID_PATTERN.test(assetId) || !UUID_PATTERN.test(subtitleId)) throw new TypeError('Media and subtitle identifiers must be UUIDs.');
  return `/api/media-library/${assetId.toLowerCase()}/subtitles/${subtitleId.toLowerCase()}`;
}

export function roomMediaSubtitlesPath(roomId: string, assetId: string): string {
  if (!UUID_PATTERN.test(roomId) || !UUID_PATTERN.test(assetId)) throw new TypeError('Room and asset identifiers must be UUIDs.');
  return `/api/room-media/${roomId.toLowerCase()}/${assetId.toLowerCase()}/subtitles`;
}

export function roomMediaSubtitleTrackPath(roomId: string, assetId: string, subtitleId: string): string {
  if (!UUID_PATTERN.test(subtitleId)) throw new TypeError('Subtitle identifier must be a UUID.');
  return `${roomMediaSubtitlesPath(roomId, assetId)}/${subtitleId.toLowerCase()}`;
}

export function roomQueueSubtitlesPath(roomId: string, itemId: string): string {
  if (!UUID_PATTERN.test(roomId) || !UUID_PATTERN.test(itemId)) throw new TypeError('Room and queue item identifiers must be UUIDs.');
  return `/api/room-queue-subtitles/${roomId.toLowerCase()}/${itemId.toLowerCase()}`;
}

export function roomQueueSubtitleTrackPath(roomId: string, itemId: string, subtitleId: string): string {
  if (!UUID_PATTERN.test(subtitleId)) throw new TypeError('Subtitle identifier must be a UUID.');
  return `${roomQueueSubtitlesPath(roomId, itemId)}/${subtitleId.toLowerCase()}`;
}

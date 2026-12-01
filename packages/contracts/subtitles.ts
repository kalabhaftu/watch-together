const SUBTITLE_CUE_RANGE = /(?:^|\n)(?:\d+\s*\n)?(?:\d{2,}:)?\d{2}:\d{2}[.,]\d{3}\s+-->\s+(?:\d{2,}:)?\d{2}:\d{2}[.,]\d{3}(?:\s+.*)?(?:\n|$)/m;

export const MAX_SUBTITLE_FILE_BYTES = 5 * 1024 * 1024;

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

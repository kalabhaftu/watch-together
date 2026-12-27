import { ServiceUnavailableException, UnprocessableEntityException } from '@nestjs/common';
import { MAX_SHARED_SUBTITLE_BYTES } from '../../../../packages/contracts/media-library.js';
import { convertSubtitleToWebVtt, readSafeSharedWebVtt } from '../../../../packages/contracts/subtitles.js';

export function openSubtitlesDownloadUrl(value: unknown): URL | null {
  if (typeof value !== 'string' || value.length > 8192) return null;
  try {
    const url = new URL(value);
    return url.origin === 'https://www.opensubtitles.com' && !url.username && !url.password &&
      url.pathname.startsWith('/download/') && url.pathname.length > '/download/'.length &&
      !url.search && !url.hash ? url : null;
  } catch { return null; }
}

export async function downloadOpenSubtitlesFile(url: URL, signal: AbortSignal): Promise<string> {
  const safeUrl = openSubtitlesDownloadUrl(url.href);
  if (!safeUrl) throw new ServiceUnavailableException('The subtitle provider returned an unsupported download link.');
  // The signed download URL is fetched without API credentials or cookies.
  const response = await fetch(safeUrl, {
    method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store', signal,
    headers: { 'User-Agent': 'WatchParty v1.0', Accept: 'text/plain, text/vtt, application/octet-stream' },
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new ServiceUnavailableException('The subtitle file is temporarily unavailable.');
  }
  const type = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  const length = response.headers.get('content-length');
  if (!response.body ||
    (length !== null && (!/^\d+$/u.test(length) || Number(length) > MAX_SHARED_SUBTITLE_BYTES)) ||
    !type || !['text/plain', 'text/vtt', 'application/octet-stream', 'application/x-subrip', 'text/srt', 'application/srt'].includes(type)) {
    await response.body?.cancel();
    throw new UnprocessableEntityException('The downloaded subtitle format is unsupported.');
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_SHARED_SUBTITLE_BYTES) {
        await reader.cancel();
        throw new UnprocessableEntityException('The downloaded subtitle is too large.');
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  try {
    const raw = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, size));
    const format = raw.replace(/^\uFEFF/u, '').startsWith('WEBVTT') ? 'subtitle.vtt' : 'subtitle.srt';
    const content = readSafeSharedWebVtt(convertSubtitleToWebVtt(format, raw));
    if (content) return content;
  } catch { /* Unsupported encoding or subtitle syntax. */ }
  throw new UnprocessableEntityException('The downloaded subtitle must contain supported plain-text cues.');
}

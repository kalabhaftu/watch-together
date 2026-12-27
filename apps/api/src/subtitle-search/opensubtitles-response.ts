import {
  MAX_SUBTITLE_SEARCH_FILES, MAX_SUBTITLE_SEARCH_PAGE, MAX_SUBTITLE_SEARCH_RESULTS, readSubtitleSearchResponse,
  type SubtitleSearchFile, type SubtitleSearchItem, type SubtitleSearchResponse,
} from '../../../../packages/contracts/subtitle-search.js';

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function displayText(value: unknown): string {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]/gu, ' ').trim().slice(0, 160).trim()
    : '';
}

function readFiles(value: unknown): SubtitleSearchFile[] {
  if (!Array.isArray(value) || value.length > MAX_SUBTITLE_SEARCH_FILES) return [];
  const files: SubtitleSearchFile[] = [];
  const ids = new Set<number>();
  const parts = new Set<number>();
  for (const file of value) {
    if (!object(file) || !Number.isSafeInteger(file.file_id) || (file.file_id as number) < 1 ||
      (file.file_id as number) > 2_147_483_647 || !Number.isSafeInteger(file.cd_number) ||
      (file.cd_number as number) < 1 || (file.cd_number as number) > 1000 ||
      ids.has(file.file_id as number) || parts.has(file.cd_number as number)) return [];
    const name = displayText(typeof file.file_name === 'string' ? file.file_name.split(/[/\\]/u).pop() : '');
    if (!name) return [];
    ids.add(file.file_id as number);
    parts.add(file.cd_number as number);
    files.push({ id: file.file_id as number, name, part: file.cd_number as number });
  }
  return files.sort((a, b) => a.part - b.part);
}

export function readOpenSubtitlesSearchResponse(value: unknown, requestedPage: number): SubtitleSearchResponse | null {
  if (!object(value) || !Array.isArray(value.data) || value.data.length > 100 ||
    !Number.isSafeInteger(value.page) || value.page !== requestedPage ||
    !Number.isSafeInteger(value.total_pages) || (value.total_pages as number) < 0) return null;
  const items: SubtitleSearchItem[] = [];
  const seen = new Set<string>();
  for (const entry of value.data) {
    if (items.length >= MAX_SUBTITLE_SEARCH_RESULTS) break;
    if (!object(entry) || entry.type !== 'subtitle' || typeof entry.id !== 'string' ||
      !/^[1-9]\d{0,11}$/u.test(entry.id) || seen.has(entry.id) || !object(entry.attributes)) continue;
    const attributes = entry.attributes;
    const language = typeof attributes.language === 'string' ? attributes.language.toLowerCase() : '';
    if (!/^[a-z]{2,3}(?:-[a-z]{2})?$/u.test(language)) continue;
    const feature = object(attributes.feature_details) ? attributes.feature_details : {};
    const title = displayText(feature.title) || displayText(feature.movie_name);
    const release = displayText(attributes.release) || title;
    if (!title || !release || typeof attributes.hearing_impaired !== 'boolean' ||
      !Number.isSafeInteger(attributes.download_count) || (attributes.download_count as number) < 0 ||
      (attributes.download_count as number) > 2_147_483_647) continue;
    const year = Number.isSafeInteger(feature.year) && (feature.year as number) >= 1800 && (feature.year as number) <= 2200
      ? feature.year as number : null;
    seen.add(entry.id);
    items.push({ id: entry.id, language, title, release, year, downloadCount: attributes.download_count as number,
      hearingImpaired: attributes.hearing_impaired, files: readFiles(attributes.files), downloadToken: null });
  }
  return readSubtitleSearchResponse({
    items, page: requestedPage,
    totalPages: Math.max(requestedPage, Math.min(MAX_SUBTITLE_SEARCH_PAGE, value.total_pages as number)),
  });
}

const MAX_PROVIDER_BYTES = 2 * 1024 * 1024;

export async function readOpenSubtitlesJson(response: Response): Promise<unknown> {
  const length = response.headers.get('content-length');
  if ((length !== null && (!/^\d+$/u.test(length) || Number(length) > MAX_PROVIDER_BYTES)) ||
    response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json' || !response.body) {
    await response.body?.cancel();
    throw new Error('Invalid provider response.');
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_PROVIDER_BYTES) {
        await reader.cancel();
        throw new Error('Provider response exceeded the limit.');
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return JSON.parse(Buffer.concat(chunks, size).toString('utf8')) as unknown;
}

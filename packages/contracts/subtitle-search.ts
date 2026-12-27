import { readSafeSharedWebVtt } from './subtitles';

export const MAX_SUBTITLE_SEARCH_RESULTS = 50;
export const MAX_SUBTITLE_SEARCH_PAGE = 5;
export const MAX_SUBTITLE_SEARCH_FILES = 8;

export type SubtitleSearchFile = { id: number; name: string; part: number };
export type SubtitleSearchDownloadRequest = { fileId: number; token: string };
export type SubtitleSearchDownloadResponse = { fileId: number; fileName: string; language: string; content: string };

export type SubtitleSearchRequest = { query: string; language: string; page: number };
export type SubtitleSearchItem = {
  id: string;
  language: string;
  release: string;
  title: string;
  year: number | null;
  downloadCount: number;
  hearingImpaired: boolean;
  files: SubtitleSearchFile[];
  downloadToken: string | null;
};
export type SubtitleSearchResponse = { items: SubtitleSearchItem[]; page: number; totalPages: number };

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max &&
    value.trim() === value && !/[\u0000-\u001f\u007f]/u.test(value);
}

function integer(value: unknown, min: number, max: number): value is number {
  return Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max;
}

function token(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 256 && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/u.test(value);
}

export function readSubtitleSearchDownloadRequest(value: unknown): SubtitleSearchDownloadRequest | null {
  if (!object(value) || Object.keys(value).length !== 2 || !integer(value.fileId, 1, 2_147_483_647) || !token(value.token)) return null;
  return { fileId: value.fileId, token: value.token };
}

export function readSubtitleSearchDownloadResponse(value: unknown): SubtitleSearchDownloadResponse | null {
  if (!object(value) || !integer(value.fileId, 1, 2_147_483_647) || !text(value.fileName, 160) ||
    !/^[^/\\]+\.vtt$/iu.test(value.fileName) || typeof value.language !== 'string' ||
    !/^[a-z]{2,3}(?:-[a-z]{2})?$/u.test(value.language)) return null;
  const content = readSafeSharedWebVtt(value.content);
  return content ? { fileId: value.fileId, fileName: value.fileName, language: value.language, content } : null;
}

export function readSubtitleSearchQuery(value: unknown): SubtitleSearchRequest | null {
  if (!object(value) || Object.keys(value).some((key) => !['query', 'language', 'page'].includes(key))) return null;
  if (typeof value.query !== 'string' || value.query.length > 120) return null;
  const query = value.query.trim();
  const language = value.language === undefined ? 'en' : value.language;
  const page = value.page === undefined ? 1 : typeof value.page === 'string' && /^[1-5]$/u.test(value.page)
    ? Number(value.page) : value.page;
  if (!text(query, 120) || query.length < 2 || typeof language !== 'string' ||
    !/^[a-z]{2,3}(?:-[a-z]{2})?$/u.test(language) || !integer(page, 1, MAX_SUBTITLE_SEARCH_PAGE)) return null;
  return { query, language, page };
}

export function readSubtitleSearchResponse(value: unknown): SubtitleSearchResponse | null {
  if (!object(value) || !integer(value.page, 1, MAX_SUBTITLE_SEARCH_PAGE) ||
    !integer(value.totalPages, 1, MAX_SUBTITLE_SEARCH_PAGE) || value.page > value.totalPages ||
    !Array.isArray(value.items) || value.items.length > MAX_SUBTITLE_SEARCH_RESULTS) return null;
  const items: SubtitleSearchItem[] = [];
  const seen = new Set<string>();
  for (const item of value.items) {
    if (!object(item) || typeof item.id !== 'string' || !/^[1-9]\d{0,11}$/u.test(item.id) || seen.has(item.id) ||
      typeof item.language !== 'string' || !/^[a-z]{2,3}(?:-[a-z]{2})?$/u.test(item.language) ||
      !text(item.release, 160) || !text(item.title, 160) ||
      !(item.year === null || integer(item.year, 1800, 2200)) || !integer(item.downloadCount, 0, 2_147_483_647) ||
      typeof item.hearingImpaired !== 'boolean' || !Array.isArray(item.files) ||
      item.files.length > MAX_SUBTITLE_SEARCH_FILES || !(item.downloadToken === null || token(item.downloadToken)) ||
      (item.downloadToken !== null && item.files.length !== 1)) return null;
    const files: SubtitleSearchFile[] = [];
    const fileIds = new Set<number>();
    const parts = new Set<number>();
    for (const file of item.files) {
      if (!object(file) || !integer(file.id, 1, 2_147_483_647) || !text(file.name, 160) ||
        /[/\\]/u.test(file.name) || !integer(file.part, 1, 1000) || fileIds.has(file.id) || parts.has(file.part)) return null;
      fileIds.add(file.id);
      parts.add(file.part);
      files.push({ id: file.id, name: file.name, part: file.part });
    }
    if (item.downloadToken !== null && files[0]?.part !== 1) return null;
    seen.add(item.id);
    items.push({ id: item.id, language: item.language, release: item.release, title: item.title,
      year: item.year, downloadCount: item.downloadCount, hearingImpaired: item.hearingImpaired,
      files, downloadToken: item.downloadToken });
  }
  return { items, page: value.page, totalPages: value.totalPages };
}

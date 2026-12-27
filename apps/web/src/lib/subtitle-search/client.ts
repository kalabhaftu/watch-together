import {
  readSubtitleSearchDownloadRequest,
  readSubtitleSearchQuery,
  readSubtitleSearchResponse,
  type SubtitleSearchDownloadRequest,
  type SubtitleSearchRequest,
} from '../../../../../packages/contracts/subtitle-search';
import {
  roomQueueSubtitlesPath,
  readSharedSubtitleTrackResponse,
} from '../../../../../packages/contracts/subtitles';

export class SubtitleSearchError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'SubtitleSearchError';
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function request(path: string, body?: SubtitleSearchDownloadRequest, signal?: AbortSignal): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: body ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', signal,
      ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new SubtitleSearchError('The subtitle service is unavailable.', 0);
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    const message = response.status === 401 ? 'Sign in to search or import subtitles.'
      : response.status === 403 || response.status === 404 ? 'This subtitle destination is unavailable.'
      : response.status === 409 ? 'This subtitle could not be saved. Check existing tracks and limits.'
      : response.status === 429 ? 'Subtitle requests are busy. Try again later.'
      : response.status === 400 ? 'Check the selection or search again.'
      : 'The subtitle service is unavailable.';
    throw new SubtitleSearchError(message, response.status);
  }
  try { return await response.json(); }
  catch (error) {
    if (signal?.aborted) throw error;
    throw new SubtitleSearchError('The subtitle service returned an invalid response.', 502);
  }
}

function invalidResponse(): never {
  throw new SubtitleSearchError('The subtitle service returned an invalid response.', 502);
}

export async function searchSubtitles(input: SubtitleSearchRequest, signal?: AbortSignal) {
  const query = readSubtitleSearchQuery(input);
  if (!query) throw new SubtitleSearchError('Check the subtitle search.', 400);
  const params = new URLSearchParams({ query: query.query, language: query.language, page: String(query.page) });
  return readSubtitleSearchResponse(await request(`/api/subtitle-search?${params}`, undefined, signal)) ?? invalidResponse();
}

async function importSubtitle(path: string, selection: SubtitleSearchDownloadRequest, signal?: AbortSignal) {
  const input = readSubtitleSearchDownloadRequest(selection);
  if (!input) throw new SubtitleSearchError('Search again to select a subtitle.', 400);
  return readSharedSubtitleTrackResponse(await request(path, input, signal))?.item ?? invalidResponse();
}

// Import only after an explicit user selection. The API authorizes the destination.
export async function importMediaLibrarySubtitle(assetId: string, selection: SubtitleSearchDownloadRequest, signal?: AbortSignal) {
  if (!UUID_PATTERN.test(assetId)) throw new SubtitleSearchError('Invalid media identifier.', 400);
  return importSubtitle(`/api/media-library/${assetId.toLowerCase()}/subtitles/import`, selection, signal);
}

export async function importQueueSubtitle(roomId: string, itemId: string, selection: SubtitleSearchDownloadRequest, signal?: AbortSignal) {
  return importSubtitle(`${roomQueueSubtitlesPath(roomId, itemId)}/import`, selection, signal);
}

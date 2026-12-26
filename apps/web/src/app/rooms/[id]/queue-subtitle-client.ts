import {
  readSharedSubtitleInput,
  readSharedSubtitleTrackResponse,
  readSharedSubtitleTracksResponse,
  roomQueueSubtitlesPath,
  roomQueueSubtitleTrackPath,
  type SharedSubtitleInput,
  type SharedSubtitleTrack,
} from '../../../../../../packages/contracts/subtitles';

export class QueueSubtitleError extends Error {
  constructor(public readonly status: number) {
    super(status === 401 ? 'Sign in again to manage subtitles.'
      : status === 403 ? 'Only the room owner can manage these subtitles.'
      : status === 404 ? 'This queue item or subtitle is no longer available.'
      : status === 409 ? 'This language may already exist, or the subtitle limit has been reached.'
      : status === 413 ? 'The converted subtitle is too large.'
      : 'The subtitle request failed. Refresh before retrying.');
  }
}

async function request(path: string, method: 'GET' | 'POST' | 'DELETE', signal: AbortSignal, body?: SharedSubtitleInput): Promise<unknown> {
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
    ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new QueueSubtitleError(response.status);
  return response.json() as Promise<unknown>;
}

export async function loadQueueSubtitles(roomId: string, itemId: string, signal: AbortSignal): Promise<SharedSubtitleTrack[]> {
  const result = readSharedSubtitleTracksResponse(await request(roomQueueSubtitlesPath(roomId, itemId), 'GET', signal));
  if (!result) throw new Error('The server returned an invalid subtitle list.');
  return result.items;
}

export async function addQueueSubtitle(roomId: string, itemId: string, input: SharedSubtitleInput, signal: AbortSignal): Promise<SharedSubtitleTrack> {
  const parsed = readSharedSubtitleInput(input);
  if (!parsed) throw new Error('Check the language, label and subtitle file. Use plain-text SRT or VTT cues.');
  const result = readSharedSubtitleTrackResponse(await request(roomQueueSubtitlesPath(roomId, itemId), 'POST', signal, parsed));
  if (!result) throw new Error('The server returned an invalid subtitle response. Refresh before retrying.');
  return result.item;
}

export async function deleteQueueSubtitle(roomId: string, itemId: string, trackId: string, signal: AbortSignal): Promise<void> {
  const result = await request(roomQueueSubtitleTrackPath(roomId, itemId, trackId), 'DELETE', signal);
  if (typeof result !== 'object' || result === null || !('deleted' in result) || result.deleted !== true) {
    throw new Error('The server returned an invalid deletion response. Refresh before retrying.');
  }
}

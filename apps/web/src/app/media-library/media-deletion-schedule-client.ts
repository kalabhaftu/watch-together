import { readMediaDeletionScheduleInput, readMediaDeletionScheduleResponse } from './media-library-contract';
import { MediaLibraryError } from './media-library-client';

export async function updateMediaDeletionSchedule(assetId: string, deleteAt: string | null): Promise<string | null> {
  const input = readMediaDeletionScheduleInput({ deleteAt });
  if (!input) throw new MediaLibraryError('Choose a valid deletion date.', 400);
  let response: Response;
  try {
    response = await fetch(`/api/media-library/${encodeURIComponent(assetId)}/deletion-schedule`, {
      method: 'PUT',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new MediaLibraryError('The media library could not be reached. Try again shortly.', 0);
  }
  let payload: unknown;
  try { payload = await response.json(); }
  catch { throw new MediaLibraryError('The media library returned an unexpected response.', 502); }
  if (!response.ok) throw new MediaLibraryError('The deletion schedule could not be saved. Check the date and try again.', response.status);
  const result = readMediaDeletionScheduleResponse(payload);
  if (!result || result.deleteAt !== deleteAt) throw new MediaLibraryError('The media library returned an unexpected response.', 502);
  return result.deleteAt;
}

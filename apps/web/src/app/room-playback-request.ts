import { roomRequest, RoomRequestError } from './room-request';

// getRandomValues also works on local HTTP staging origins where randomUUID may be unavailable.
function createPlaybackRequestId(): string | null {
  if (!globalThis.crypto?.getRandomValues) return null;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** A lost response may be retried once with the same server-side request ID. */
export async function requestPlaybackCommand(path: string, command: Record<string, unknown>): Promise<unknown> {
  const requestId = createPlaybackRequestId();
  const body = requestId ? { ...command, requestId } : command;
  try { return await roomRequest(path, 'POST', body); }
  catch (error) {
    if (!requestId || !(error instanceof RoomRequestError) || ![0, 502, 503, 504].includes(error.status)) throw error;
    return roomRequest(path, 'POST', body);
  }
}

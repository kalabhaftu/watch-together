import {
  readBufferingPauseResult, readRoomBufferingPausePolicy, type RoomBufferingPausePolicy,
} from '../../../../../../packages/contracts/room-buffering-pause';
import { roomRequest, RoomRequestError } from '../../room-request';

const POLICY_CHANGED = 'watch:room-buffering-pause-policy-changed';
const path = (roomId: string) => `/api/rooms/${encodeURIComponent(roomId)}/playback-buffering`;

export async function getBufferingPausePolicy(roomId: string): Promise<RoomBufferingPausePolicy> {
  const policy = readRoomBufferingPausePolicy(await roomRequest(path(roomId), 'GET'));
  if (!policy) throw new RoomRequestError('Unexpected buffering policy response.', 502);
  return policy;
}

export async function updateBufferingPausePolicy(roomId: string, enabled: boolean): Promise<RoomBufferingPausePolicy> {
  const policy = readRoomBufferingPausePolicy(await roomRequest(path(roomId), 'PUT', { enabled }));
  if (!policy) throw new RoomRequestError('Unexpected buffering policy response.', 502);
  window.dispatchEvent(new CustomEvent(POLICY_CHANGED, { detail: roomId }));
  return policy;
}

export async function reportBufferingPause(roomId: string, expectedRevision: number): Promise<boolean> {
  const result = readBufferingPauseResult(await roomRequest(`${path(roomId)}/report`, 'POST', { expectedRevision }));
  if (!result) throw new RoomRequestError('Unexpected buffering report response.', 502);
  return result.paused;
}

export function onBufferingPausePolicyChanged(roomId: string, callback: () => void): () => void {
  const listener = (event: Event) => { if (event instanceof CustomEvent && event.detail === roomId) callback(); };
  window.addEventListener(POLICY_CHANGED, listener);
  return () => window.removeEventListener(POLICY_CHANGED, listener);
}

import { invoke } from '@tauri-apps/api/core';
import {
  readRoomPlaybackStreamSession,
  readRoomPlaybackStreamStopResponse,
  readRoomPlaybackStreamStopRequest,
  readRoomPlaybackStreamTokenRequest,
  type RoomPlaybackStreamRole,
  type RoomPlaybackStreamSession,
} from '../../../packages/contracts/room-livekit';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function requestDesktopPlaybackStreamSession(input: {
  roomId: string;
  role: RoomPlaybackStreamRole;
  sourceFingerprint: string;
  streamSessionId?: string;
}): Promise<RoomPlaybackStreamSession> {
  if (!UUID_PATTERN.test(input.roomId)) throw new Error('Choose a valid room before using a host stream.');
  const request = readRoomPlaybackStreamTokenRequest({
    role: input.role,
    sourceFingerprint: input.sourceFingerprint,
    ...(input.streamSessionId ? { streamSessionId: input.streamSessionId } : {}),
  });
  if (!request) throw new Error('The playback stream request is invalid.');
  const response = await invoke<unknown>('desktop_playback_stream_token', {
    roomId: input.roomId,
    role: request.role,
    sourceFingerprint: request.sourceFingerprint,
    streamSessionId: request.role === 'subscriber' ? request.streamSessionId : null,
  });
  const session = readRoomPlaybackStreamSession(response, {
    allowInsecureLocalhost: import.meta.env.DEV,
    expectedRoomName: input.role === 'publisher'
      ? undefined
      : `watch-playback:${input.roomId.toLowerCase()}:${input.streamSessionId}`,
    expectedRole: input.role,
    expectedSourceFingerprint: input.sourceFingerprint,
    ...(input.streamSessionId ? { expectedStreamSessionId: input.streamSessionId } : {}),
  });
  if (!session) throw new Error('The playback stream service returned invalid connection information.');
  const expectedRoomName = `watch-playback:${input.roomId.toLowerCase()}:${session.streamSessionId}`;
  if (session.roomName !== expectedRoomName) throw new Error('The playback stream belongs to a different room.');
  return session;
}

export async function stopDesktopPlaybackStream(input: {
  roomId: string;
  sourceFingerprint: string;
  streamSessionId: string;
}): Promise<void> {
  if (!UUID_PATTERN.test(input.roomId)) throw new Error('Choose a valid room before stopping the host stream.');
  const request = readRoomPlaybackStreamStopRequest({
    sourceFingerprint: input.sourceFingerprint,
    streamSessionId: input.streamSessionId,
  });
  if (!request) throw new Error('The playback stream stop request is invalid.');
  const response = await invoke<unknown>('desktop_stop_playback_stream', {
    roomId: input.roomId,
    sourceFingerprint: request.sourceFingerprint,
    streamSessionId: request.streamSessionId,
  });
  if (!readRoomPlaybackStreamStopResponse(response)) {
    throw new Error('The playback stream service returned an invalid stop response.');
  }
}

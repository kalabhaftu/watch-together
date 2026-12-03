import { invoke } from '@tauri-apps/api/core';
import { readRoomLiveKitSession, type RoomLiveKitSession } from '../../../packages/contracts/room-livekit';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function requestDesktopRoomLiveKitSession(roomId: string): Promise<RoomLiveKitSession> {
  if (!UUID_PATTERN.test(roomId)) throw new Error('Choose a valid room before joining voice.');
  const response = await invoke<unknown>('desktop_room_livekit_token', { roomId });
  const session = readRoomLiveKitSession(response, {
    allowInsecureLocalhost: import.meta.env.DEV,
    expectedRoomName: `watch:${roomId.toLowerCase()}`,
  });
  if (!session) throw new Error('The voice service returned invalid connection information.');
  return session;
}

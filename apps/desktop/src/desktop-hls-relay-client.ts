import { invoke } from '@tauri-apps/api/core';
import { roomHlsFileType, roomHlsMasterPath, ROOM_HLS_MAX_FILE_BYTES, ROOM_HLS_MAX_PLAYLIST_BYTES } from '../../../packages/contracts/room-hls-relay';

export type DesktopRelayScope = { roomId: string; accountId: string };

export async function createDesktopHlsRelay({ roomId, accountId }: DesktopRelayScope) {
  const result: unknown = await invoke('desktop_create_room_hls_relay', { roomId, expectedAccountId: accountId });
  if (!result || typeof result !== 'object' || !('sessionId' in result) || typeof result.sessionId !== 'string')
    throw new Error('Invalid relay session.');
  const master = roomHlsMasterPath(roomId.toLowerCase(), result.sessionId.toLowerCase());
  if (!master) throw new Error('Invalid relay session.');
  return { relayId: result.sessionId.toLowerCase(), master };
}

export async function uploadDesktopHlsRelay(scope: DesktopRelayScope, relayId: string, name: string, body: ArrayBuffer) {
  const type = roomHlsFileType(name);
  const limit = type === 'application/vnd.apple.mpegurl' ? ROOM_HLS_MAX_PLAYLIST_BYTES : ROOM_HLS_MAX_FILE_BYTES;
  if (!type || !body.byteLength || body.byteLength > limit) throw new Error('Invalid relay file.');
  await invoke('desktop_upload_room_hls_relay', body, { headers: {
    'x-watch-room': scope.roomId, 'x-watch-account': scope.accountId, 'x-watch-relay': relayId, 'x-watch-file': name,
  } });
}

export function readDesktopHlsRelay(scope: DesktopRelayScope, relayId: string) {
  return invoke<boolean>('desktop_read_room_hls_relay', {
    roomId: scope.roomId, relayId, expectedAccountId: scope.accountId,
  });
}

export function stopDesktopHlsRelay(scope: DesktopRelayScope, relayId: string) {
  return invoke<void>('desktop_stop_room_hls_relay', {
    roomId: scope.roomId, relayId, expectedAccountId: scope.accountId,
  });
}

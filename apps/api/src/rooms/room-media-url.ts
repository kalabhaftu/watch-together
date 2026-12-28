import { roomMediaAssetIdFromPlaybackUrl } from '../../../../packages/contracts/room-media.js';

export function isRoomMediaPlaybackUrl(value: string): boolean {
  try {
    return decodeURIComponent(new URL(value).pathname).toLowerCase().startsWith('/api/room-media/');
  } catch {
    return false;
  }
}

export function roomMediaAssetIdForQueueUrl(value: string, roomId: string): string | null {
  return roomMediaAssetIdFromPlaybackUrl(value, roomId);
}

export function isRoomMediaHlsMasterUrl(value: string): boolean {
  try {
    return new URL(value).pathname.toLowerCase().endsWith('/hls/master.m3u8');
  } catch {
    return false;
  }
}

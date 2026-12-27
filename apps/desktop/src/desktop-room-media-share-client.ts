import { invoke } from '@tauri-apps/api/core';
import { readQueueItemResponse } from '../../../packages/contracts/room-playback';
import { roomMediaAssetIdFromPlaybackUrl } from '../../../packages/contracts/room-media';

export async function shareDesktopLibraryMedia(roomId: string, assetId: string, accountId: string) {
  const result: unknown = await invoke('desktop_share_media_to_room', {
    roomId, assetId, expectedAccountId: accountId,
  });
  const parsed = readQueueItemResponse(result, roomId.toLowerCase(), import.meta.env.DEV);
  if (!parsed || roomMediaAssetIdFromPlaybackUrl(parsed.item.sourceUrl, roomId) !== assetId.toLowerCase()) {
    throw new Error('The room queue returned an unexpected response.');
  }
  return parsed.item;
}

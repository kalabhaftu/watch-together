import { isDirectMessageUserId } from '../../../packages/contracts/direct-messages';
import { isRoomMessageClientId } from '../../../packages/contracts/room-messages';
import { markDesktopAccountDeleted } from './desktop-deleted-account-guard';
import { clearDesktopDirectMessageOutboxForAccount } from './desktop-direct-message-outbox';
import { clearDesktopRoomMessageOutboxForAccount } from './desktop-room-message-outbox';
import { clearDesktopMediaDownloadCache } from './desktop-media-download-cache-client';
import { clearDesktopMediaCachePreference } from './useDesktopMediaCachePreference';

/**
 * Clears this account's local drafts and media cache after fencing future draft writes.
 * If clearing fails and the app restarts, orphaned drafts may remain locally; the server
 * rejects sends for deleted accounts, and deleted accounts cannot sign in again.
 */
export async function clearDesktopAccountLocalDataOnThisDevice(accountId: string): Promise<boolean> {
  if (!isRoomMessageClientId(accountId) || !isDirectMessageUserId(accountId)) {
    throw new Error('Account identifier is invalid.');
  }

  const normalizedAccountId = accountId.toLowerCase();
  markDesktopAccountDeleted(normalizedAccountId);
  clearDesktopMediaCachePreference(normalizedAccountId);

  const results = await Promise.allSettled([
    clearDesktopRoomMessageOutboxForAccount(normalizedAccountId),
    clearDesktopDirectMessageOutboxForAccount(normalizedAccountId),
    clearDesktopMediaDownloadCache(normalizedAccountId),
  ]);
  return results.every((result) => result.status === 'fulfilled');
}

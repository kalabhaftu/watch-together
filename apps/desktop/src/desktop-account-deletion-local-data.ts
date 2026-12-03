import { isDirectMessageUserId } from '../../../packages/contracts/direct-messages';
import { isRoomMessageClientId } from '../../../packages/contracts/room-messages';
import { markDesktopAccountDeleted } from './desktop-deleted-account-guard';
import { clearDesktopDirectMessageOutboxForAccount } from './desktop-direct-message-outbox';
import { clearDesktopRoomMessageOutboxForAccount } from './desktop-room-message-outbox';

/**
 * Clears this account's local message drafts after fencing future writes in this process.
 * If clearing fails and the app restarts, orphaned drafts may remain locally; the server
 * rejects sends for deleted accounts, and deleted accounts cannot sign in again.
 */
export async function clearDesktopAccountOutboxesOnThisDevice(accountId: string): Promise<boolean> {
  if (!isRoomMessageClientId(accountId) || !isDirectMessageUserId(accountId)) {
    throw new Error('Account identifier is invalid.');
  }

  const normalizedAccountId = accountId.toLowerCase();
  markDesktopAccountDeleted(normalizedAccountId);

  const results = await Promise.allSettled([
    clearDesktopRoomMessageOutboxForAccount(normalizedAccountId),
    clearDesktopDirectMessageOutboxForAccount(normalizedAccountId),
  ]);
  return results.every((result) => result.status === 'fulfilled');
}

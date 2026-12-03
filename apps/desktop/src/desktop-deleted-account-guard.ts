import { isRoomMessageClientId } from '../../../packages/contracts/room-messages';

const deletedAccountIds = new Set<string>();

export function markDesktopAccountDeleted(accountId: string): void {
  if (!isRoomMessageClientId(accountId)) {
    throw new Error('Account identifier is invalid.');
  }
  deletedAccountIds.add(accountId.toLowerCase());
}

export function isDesktopAccountDeleted(accountId: string): boolean {
  return isRoomMessageClientId(accountId) && deletedAccountIds.has(accountId.toLowerCase());
}

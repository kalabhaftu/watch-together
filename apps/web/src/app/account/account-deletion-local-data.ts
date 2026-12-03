import { clearDirectMessageOutboxForAccount } from '../messages/direct-message-outbox';
import { clearRoomOutboxForAccount } from '../rooms/room-message-outbox';

/** Clears unsent messages from this browser after the server confirms deletion. */
export async function clearAccountOutboxesOnThisDevice(accountId: string): Promise<boolean> {
  const outcomes = await Promise.allSettled([
    clearDirectMessageOutboxForAccount(accountId),
    clearRoomOutboxForAccount(accountId),
  ]);
  return outcomes.every((outcome) => outcome.status === 'fulfilled');
}

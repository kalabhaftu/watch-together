import { clearDirectMessageOutboxForAccount } from '../messages/direct-message-outbox';
import { clearLocalPlaybackSessionDataOnThisDevice } from '../rooms/local-file-playback-storage';
import { clearRoomOutboxForAccount } from '../rooms/room-message-outbox';

/** Clears unsent messages and device-local playback state after the server confirms sign-out or deletion. */
export async function clearAccountOutboxesOnThisDevice(accountId: string): Promise<boolean> {
  const outcomes = await Promise.allSettled([
    clearDirectMessageOutboxForAccount(accountId),
    clearRoomOutboxForAccount(accountId),
    clearLocalPlaybackSessionDataOnThisDevice(),
  ]);
  return outcomes.every((outcome) => outcome.status === 'fulfilled' && outcome.value !== false);
}

import { useCallback } from 'react';
import { roomRequest, RoomRequestError } from '../../room-request';

export function useRoomLeave({
  roomId,
  onBusyChange,
  onMessage,
  onLeft,
}: {
  roomId: string;
  onBusyChange: (busy: boolean) => void;
  onMessage: (message: string) => void;
  onLeft: () => void;
}) {
  return useCallback(async function leaveRoom() {
    onBusyChange(true);
    onMessage('');
    try {
      await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/leave`, 'POST');
      onLeft();
    } catch (cause) {
      onMessage(cause instanceof RoomRequestError ? cause.message : 'Could not leave this room. Try again.');
      onBusyChange(false);
    }
  }, [onBusyChange, onLeft, onMessage, roomId]);
}

import { useCallback, type Dispatch, type SetStateAction } from 'react';
import type { DesktopAction, RoomDetail } from './desktop-contracts';
import { setDesktopRoomLocked } from './desktop-room-access';

export function useDesktopRoomAccessActions({
  selectedRoom,
  setSelectedRoom,
  setAction,
  setError,
  setNotice,
  readableError,
}: {
  selectedRoom: RoomDetail | null;
  setSelectedRoom: Dispatch<SetStateAction<RoomDetail | null>>;
  setAction: Dispatch<SetStateAction<DesktopAction>>;
  setError: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string>>;
  readableError(error: unknown): string;
}) {
  const setRoomLocked = useCallback(async (locked: boolean) => {
    if (!selectedRoom || selectedRoom.role !== 'owner' || selectedRoom.locked === locked) return;
    const roomId = selectedRoom.id;
    setAction('lock-room');
    setError('');
    setNotice('');
    try {
      const updatedLocked = await setDesktopRoomLocked(roomId, locked);
      setSelectedRoom((current) => current?.id === roomId ? { ...current, locked: updatedLocked } : current);
      setNotice(updatedLocked ? 'Room locked. New members cannot join.' : 'Room unlocked. Valid invitations can be used again.');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  }, [readableError, selectedRoom, setAction, setError, setNotice, setSelectedRoom]);

  return { setRoomLocked };
}

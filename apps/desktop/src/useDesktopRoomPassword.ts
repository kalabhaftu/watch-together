import { useCallback, type Dispatch, type SetStateAction } from 'react';
import type { DesktopAction, RoomDetail, RoomSummary } from './desktop-contracts';
import { setDesktopRoomPassword as updateRoomPassword } from './desktop-room-password';

type DesktopRoomPasswordOptions = {
  selectedRoom: RoomDetail | null;
  setSelectedRoom: Dispatch<SetStateAction<RoomDetail | null>>;
  setRooms: Dispatch<SetStateAction<RoomSummary[]>>;
  setAction: Dispatch<SetStateAction<DesktopAction>>;
  setError: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string>>;
  readableError(error: unknown): string;
};

export function useDesktopRoomPassword({
  selectedRoom,
  setSelectedRoom,
  setRooms,
  setAction,
  setError,
  setNotice,
  readableError,
}: DesktopRoomPasswordOptions) {
  return useCallback(async (password: string | null): Promise<boolean> => {
    if (!selectedRoom || selectedRoom.role !== 'owner') return false;
    const roomId = selectedRoom.id;
    setAction('update-room-password');
    setError('');
    setNotice('');
    try {
      const passwordProtected = await updateRoomPassword(roomId, password);
      setSelectedRoom((current) => current?.id === roomId ? { ...current, passwordProtected } : current);
      setRooms((current) => current.map((room) => room.id === roomId ? { ...room, passwordProtected } : room));
      setNotice(passwordProtected ? 'Room password enabled.' : 'Room password removed.');
      return true;
    } catch (cause) {
      setError(readableError(cause));
      return false;
    } finally {
      setAction(null);
    }
  }, [readableError, selectedRoom, setAction, setError, setNotice, setRooms, setSelectedRoom]);
}

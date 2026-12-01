import { useCallback, type Dispatch, type SetStateAction } from 'react';
import type { DesktopAction, RoomDetail, RoomSummary } from './desktop-contracts';
import { setDesktopRoomCapacity as updateRoomCapacity } from './desktop-room-capacity';

type DesktopRoomCapacityOptions = {
  selectedRoom: RoomDetail | null;
  setSelectedRoom: Dispatch<SetStateAction<RoomDetail | null>>;
  setRooms: Dispatch<SetStateAction<RoomSummary[]>>;
  setAction: Dispatch<SetStateAction<DesktopAction>>;
  setError: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string>>;
  readableError(error: unknown): string;
};

export function useDesktopRoomCapacity({
  selectedRoom,
  setSelectedRoom,
  setRooms,
  setAction,
  setError,
  setNotice,
  readableError,
}: DesktopRoomCapacityOptions) {
  return useCallback(async (maxMembers: number) => {
    if (!selectedRoom || selectedRoom.role !== 'owner' || selectedRoom.maxMembers === maxMembers) return;
    const roomId = selectedRoom.id;
    setAction('update-room-capacity');
    setError('');
    setNotice('');
    try {
      const updatedCapacity = await updateRoomCapacity(roomId, maxMembers);
      setSelectedRoom((current) => current?.id === roomId ? { ...current, maxMembers: updatedCapacity } : current);
      setRooms((current) => current.map((room) => room.id === roomId ? { ...room, maxMembers: updatedCapacity } : room));
      setNotice(`Room capacity updated to ${updatedCapacity} members.`);
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  }, [readableError, selectedRoom, setAction, setError, setNotice, setRooms, setSelectedRoom]);
}

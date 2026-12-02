import { useCallback, useRef, type Dispatch, type SetStateAction } from 'react';
import type { DesktopAction, RoomDetail, RoomSummary } from './desktop-contracts';
import { setDesktopRoomLocked } from './desktop-room-access';
import { removeDesktopRoomMember } from './desktop-room-members';

export function useDesktopRoomAccessActions({
  selectedRoom,
  setSelectedRoom,
  setRooms,
  setAction,
  setError,
  setNotice,
  readableError,
}: {
  selectedRoom: RoomDetail | null;
  setSelectedRoom: Dispatch<SetStateAction<RoomDetail | null>>;
  setRooms: Dispatch<SetStateAction<RoomSummary[]>>;
  setAction: Dispatch<SetStateAction<DesktopAction>>;
  setError: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string>>;
  readableError(error: unknown): string;
}) {
  const memberRemovalRequests = useRef(new Set<string>());

  const removeRoomMember = useCallback(async (memberId: string) => {
    if (!selectedRoom || selectedRoom.role !== 'owner') return;
    const member = selectedRoom.members.find((candidate) => candidate.userId === memberId);
    if (!member || member.role === 'owner' || member.userId === selectedRoom.ownerId) return;

    const roomId = selectedRoom.id;
    const requestKey = `${roomId}:${memberId}`;
    if (memberRemovalRequests.current.has(requestKey)) return;
    memberRemovalRequests.current.add(requestKey);

    setAction('remove-room-member');
    setError('');
    setNotice('');
    try {
      await removeDesktopRoomMember(roomId, memberId);
      setSelectedRoom((current) => {
        if (current?.id !== roomId || !current.members.some((candidate) => candidate.userId === memberId)) return current;
        return {
          ...current,
          memberCount: Math.max(1, current.memberCount - 1),
          members: current.members.filter((candidate) => candidate.userId !== memberId),
        };
      });
      setRooms((current) => current.map((room) => room.id === roomId
        ? { ...room, memberCount: Math.max(1, room.memberCount - 1) }
        : room));
      setNotice(`${member.displayName} was removed from the room.`);
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      memberRemovalRequests.current.delete(requestKey);
      setAction(null);
    }
  }, [readableError, selectedRoom, setAction, setError, setNotice, setRooms, setSelectedRoom]);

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

  return { removeRoomMember, setRoomLocked };
}

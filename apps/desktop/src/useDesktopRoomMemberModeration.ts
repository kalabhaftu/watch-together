import { useCallback, useRef, type Dispatch, type SetStateAction } from 'react';
import type { DesktopAction, RoomDetail, RoomSummary } from './desktop-contracts';
import { banDesktopRoomMember } from './desktop-room-bans-client';
import { removeDesktopRoomMember } from './desktop-room-members';

function updateRoomMember(
  current: RoomDetail | null,
  roomId: string,
  memberId: string,
): RoomDetail | null {
  if (current?.id !== roomId || !current.members.some((candidate) => candidate.userId === memberId)) return current;
  return {
    ...current,
    memberCount: Math.max(1, current.memberCount - 1),
    members: current.members.filter((candidate) => candidate.userId !== memberId),
  };
}

export function useDesktopRoomMemberModeration({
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
  const activeRequests = useRef(new Set<string>());

  const removeRoomMember = useCallback(async (memberId: string) => {
    if (!selectedRoom || selectedRoom.role !== 'owner') return;
    const member = selectedRoom.members.find((candidate) => candidate.userId === memberId);
    if (!member || member.role === 'owner' || member.userId === selectedRoom.ownerId) return;

    const roomId = selectedRoom.id;
    const requestKey = `${roomId}:${memberId}`;
    if (activeRequests.current.has(requestKey)) return;
    activeRequests.current.add(requestKey);

    setAction('remove-room-member');
    setError('');
    setNotice('');
    try {
      await removeDesktopRoomMember(roomId, memberId);
      setSelectedRoom((current) => updateRoomMember(current, roomId, memberId));
      setRooms((current) => current.map((room) => room.id === roomId
        ? { ...room, memberCount: Math.max(1, room.memberCount - 1) }
        : room));
      setNotice(`${member.displayName} was removed from the room.`);
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      activeRequests.current.delete(requestKey);
      setAction(null);
    }
  }, [readableError, selectedRoom, setAction, setError, setNotice, setRooms, setSelectedRoom]);

  const banRoomMember = useCallback(async (memberId: string) => {
    if (!selectedRoom || selectedRoom.role !== 'owner') return;
    const member = selectedRoom.members.find((candidate) => candidate.userId === memberId);
    if (!member || member.role === 'owner' || member.userId === selectedRoom.ownerId) return;

    const roomId = selectedRoom.id;
    const requestKey = `${roomId}:${memberId}`;
    if (activeRequests.current.has(requestKey)) return;
    activeRequests.current.add(requestKey);

    setAction('ban-room-member');
    setError('');
    setNotice('');
    try {
      await banDesktopRoomMember(roomId, memberId);
      setSelectedRoom((current) => updateRoomMember(current, roomId, memberId));
      setRooms((current) => current.map((room) => room.id === roomId
        ? { ...room, memberCount: Math.max(1, room.memberCount - 1) }
        : room));
      setNotice(`${member.displayName} was banned and removed from the room.`);
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      activeRequests.current.delete(requestKey);
      setAction(null);
    }
  }, [readableError, selectedRoom, setAction, setError, setNotice, setRooms, setSelectedRoom]);

  return { removeRoomMember, banRoomMember };
}

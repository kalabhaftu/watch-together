import { useCallback, useRef, type Dispatch, type SetStateAction } from 'react';
import type { DesktopAction, RoomDetail, RoomSummary } from './desktop-contracts';
import { transferDesktopRoomOwnership } from './desktop-room-ownership';

type DesktopRoomOwnershipOptions = {
  userId: string | null;
  selectedRoom: RoomDetail | null;
  setSelectedRoom: Dispatch<SetStateAction<RoomDetail | null>>;
  setRooms: Dispatch<SetStateAction<RoomSummary[]>>;
  setAction: Dispatch<SetStateAction<DesktopAction>>;
  setError: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string>>;
  readableError(error: unknown): string;
};

export function useDesktopRoomOwnership({
  userId,
  selectedRoom,
  setSelectedRoom,
  setRooms,
  setAction,
  setError,
  setNotice,
  readableError,
}: DesktopRoomOwnershipOptions) {
  const pendingRooms = useRef(new Set<string>());

  return useCallback(async (targetUserId: string) => {
    if (!selectedRoom || selectedRoom.role !== 'owner' || !userId) return;
    const target = selectedRoom.members.find((member) =>
      member.userId.toLowerCase() === targetUserId.toLowerCase(),
    );
    if (!target || target.role === 'owner' || target.userId.toLowerCase() === userId.toLowerCase()) return;

    const roomId = selectedRoom.id;
    if (pendingRooms.current.has(roomId)) return;
    pendingRooms.current.add(roomId);
    setAction('transfer-room-ownership');
    setError('');
    setNotice('');
    try {
      const transferred = await transferDesktopRoomOwnership(roomId, target.userId);
      setSelectedRoom((current) => {
        if (current?.id !== roomId) return current;
        return {
          ...current,
          ownerId: transferred.ownerId,
          role: transferred.role,
          memberCount: transferred.memberCount,
          maxMembers: transferred.maxMembers,
          passwordProtected: transferred.passwordProtected,
          members: current.members.map((member) => {
            if (member.userId.toLowerCase() === target.userId.toLowerCase()) return { ...member, role: 'owner' };
            if (member.userId.toLowerCase() === userId.toLowerCase()) return { ...member, role: 'member' };
            return member;
          }),
        };
      });
      setRooms((current) => current.map((room) => room.id === roomId
        ? {
          ...room,
          ownerId: transferred.ownerId,
          role: transferred.role,
          memberCount: transferred.memberCount,
          maxMembers: transferred.maxMembers,
          passwordProtected: transferred.passwordProtected,
        }
        : room));
      setNotice(`Ownership transferred to @${target.username}. You remain a room member.`);
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      pendingRooms.current.delete(roomId);
      setAction(null);
    }
  }, [readableError, selectedRoom, setAction, setError, setNotice, setRooms, setSelectedRoom, userId]);
}

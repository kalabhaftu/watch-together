import type { Dispatch, SetStateAction } from 'react';
import type { RoomDetails, RoomMember, RoomSummary } from '../../room-contracts';
import type { RoomMetadata } from './room-metadata-contract';

type RoomDetailsSetter = Dispatch<SetStateAction<RoomDetails | null>>;

export function createRoomDetailUpdates(
  setDetails: RoomDetailsSetter,
  setMessage: Dispatch<SetStateAction<string>>,
) {
  function updateMetadata(room: RoomMetadata) {
    setDetails((current) => current ? { ...current, room: { ...current.room, ...room } } : current);
  }

  function updateLock(locked: boolean) {
    setDetails((current) => current ? { ...current, room: { ...current.room, locked } } : current);
  }

  function updateCapacity(maxMembers: number) {
    setDetails((current) => current ? { ...current, room: { ...current.room, maxMembers } } : current);
  }

  function updatePasswordProtection(passwordProtected: boolean) {
    setDetails((current) => current ? { ...current, room: { ...current.room, passwordProtected } } : current);
  }

  function memberRemoved(memberId: string) {
    setDetails((current) => {
      if (!current || memberId.toLowerCase() === current.room.ownerId.toLowerCase()) return current;
      const members = current.members.filter((member) => member.userId.toLowerCase() !== memberId.toLowerCase());
      if (members.length === current.members.length) return current;
      return {
        ...current,
        room: { ...current.room, memberCount: Math.max(1, current.room.memberCount - 1) },
        members,
      };
    });
  }

  function ownershipTransferred(room: RoomSummary, recipient: RoomMember) {
    setDetails((current) => current?.room.id.toLowerCase() === room.id.toLowerCase()
      ? {
          ...current,
          room: { ...current.room, ownerId: room.ownerId, role: room.role },
          members: current.members.map((member) => {
            const memberId = member.userId.toLowerCase();
            if (memberId === room.ownerId.toLowerCase()) return { ...member, role: 'owner' };
            if (memberId === current.room.ownerId.toLowerCase()) return { ...member, role: 'member' };
            return member;
          }),
        }
      : current);
    setMessage(`Ownership transferred to ${recipient.displayName}. You are now a member; other members may need to reload the room to see the change.`);
  }

  return {
    updateMetadata,
    updateLock,
    updateCapacity,
    updatePasswordProtection,
    memberRemoved,
    ownershipTransferred,
  };
}

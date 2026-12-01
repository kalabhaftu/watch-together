import { useCallback, useEffect, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { DesktopAction, Invite, RoomDetail, RoomSummary } from './desktop-contracts';
import { setDesktopRoomLocked } from './desktop-room-access';
import { removeDesktopRoomMember } from './desktop-room-members';
import { useDesktopRoomCapacity } from './useDesktopRoomCapacity';
import { useDesktopRoomOwnership } from './useDesktopRoomOwnership';
import type { RoomMetadataUpdate } from './desktop-room-metadata';

type DesktopRoomsOptions = {
  userId: string | null;
  setAction: Dispatch<SetStateAction<DesktopAction>>;
  setError: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string>>;
  showRoomsView: () => void;
  readableError(error: unknown): string;
};

function inviteTokenFrom(value: string): string | null {
  const trimmed = value.trim();
  if (/^[A-Za-z0-9_-]{43}$/.test(trimmed)) return trimmed;

  try {
    const url = new URL(trimmed);
    const fragment = new URLSearchParams(url.hash.replace(/^#/, ''));
    const query = new URLSearchParams(url.search);
    const token = fragment.get('invite') ?? fragment.get('token') ?? query.get('invite') ?? query.get('token');
    if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) return token;
    const pathToken = url.pathname.match(/\/(?:join\/)?([A-Za-z0-9_-]{43})\/?$/)?.[1];
    return pathToken ?? null;
  } catch {
    return null;
  }
}

export function useDesktopRooms({
  userId,
  setAction,
  setError,
  setNotice,
  showRoomsView,
  readableError,
}: DesktopRoomsOptions) {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [roomsError, setRoomsError] = useState('');
  const [selectedRoom, setSelectedRoom] = useState<RoomDetail | null>(null);
  const [roomLoading, setRoomLoading] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [createdInvite, setCreatedInvite] = useState<Invite | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const roomListRequest = useRef(0);
  const roomDetailRequest = useRef(0);
  const memberRemovalRequests = useRef(new Set<string>());
  const setRoomCapacity = useDesktopRoomCapacity({
    selectedRoom,
    setSelectedRoom,
    setRooms,
    setAction,
    setError,
    setNotice,
    readableError,
  });
  const transferRoomOwnership = useDesktopRoomOwnership({
    userId,
    selectedRoom,
    setSelectedRoom,
    setRooms,
    setAction,
    setError,
    setNotice,
    readableError,
  });

  const resetRooms = useCallback(() => {
    roomListRequest.current += 1;
    roomDetailRequest.current += 1;
    setRooms([]);
    setRoomsError('');
    setSelectedRoom(null);
    setCreatedInvite(null);
    setRoomsLoading(false);
    setRoomLoading(false);
  }, []);

  const loadRooms = useCallback(async () => {
    const requestVersion = ++roomListRequest.current;
    setRoomsLoading(true);
    setRoomsError('');
    try {
      const result = await invoke<{ rooms: RoomSummary[] }>('desktop_list_rooms');
      if (roomListRequest.current === requestVersion) setRooms(result.rooms);
    } catch (cause) {
      if (roomListRequest.current === requestVersion) setRoomsError(readableError(cause));
    } finally {
      if (roomListRequest.current === requestVersion) setRoomsLoading(false);
    }
  }, [readableError]);

  const openRoom = useCallback(async (roomId: string) => {
    const requestVersion = ++roomDetailRequest.current;
    setRoomLoading(true);
    setError('');
    setNotice('');
    setCreatedInvite(null);
    try {
      const result = await invoke<{ room: RoomDetail }>('desktop_room_detail', { roomId });
      if (roomDetailRequest.current !== requestVersion) return;
      setSelectedRoom(result.room);
      showRoomsView();
    } catch (cause) {
      if (roomDetailRequest.current === requestVersion) setError(readableError(cause));
    } finally {
      if (roomDetailRequest.current === requestVersion) setRoomLoading(false);
    }
  }, [readableError, setError, setNotice, showRoomsView]);

  useEffect(() => {
    if (!userId) {
      resetRooms();
      return;
    }
    void loadRooms();
  }, [loadRooms, resetRooms, userId]);

  const createRoom = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAction('create-room');
    setError('');
    setNotice('');
    try {
      const result = await invoke<{ room: RoomSummary }>('desktop_create_room', { name: roomName.trim() });
      setRoomName('');
      await loadRooms();
      await openRoom(result.room.id);
      setNotice('Room created.');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  }, [loadRooms, openRoom, readableError, roomName, setAction, setError, setNotice]);

  const joinRoom = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const token = inviteTokenFrom(inviteInput);
    if (!token) {
      setError('Enter a valid room invitation token or link.');
      return;
    }
    setAction('join-room');
    setError('');
    setNotice('');
    try {
      const result = await invoke<{ room: RoomSummary }>('desktop_join_invite', { token });
      setInviteInput('');
      await loadRooms();
      await openRoom(result.room.id);
      setNotice(`Joined ${result.room.name}.`);
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  }, [inviteInput, loadRooms, openRoom, readableError, setAction, setError, setNotice]);

  const createInvite = useCallback(async () => {
    if (!selectedRoom) return;
    setAction('invite');
    setError('');
    setNotice('');
    setCopyState('idle');
    try {
      const result = await invoke<{ invite: Invite }>('desktop_create_invite', {
        roomId: selectedRoom.id,
        expiresInMinutes: 24 * 60,
        maxUses: 5,
      });
      setCreatedInvite(result.invite);
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  }, [readableError, selectedRoom, setAction, setError, setNotice]);

  const copyInvite = useCallback(async () => {
    if (!createdInvite) return;
    try {
      await navigator.clipboard.writeText(createdInvite.inviteUrl);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  }, [createdInvite]);

  const leaveRoom = useCallback(async () => {
    if (!selectedRoom || selectedRoom.role === 'owner') return;
    setAction('leave-room');
    setError('');
    setNotice('');
    try {
      await invoke('desktop_leave_room', { roomId: selectedRoom.id });
      setSelectedRoom(null);
      setCreatedInvite(null);
      await loadRooms();
      setNotice('You left the room.');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  }, [loadRooms, readableError, selectedRoom, setAction, setError, setNotice]);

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
  }, [readableError, selectedRoom, setAction, setError, setNotice]);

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
  }, [readableError, selectedRoom, setAction, setError, setNotice]);

  const clearSelectedRoom = useCallback(() => setSelectedRoom(null), []);
  const backToRooms = useCallback(() => {
    setSelectedRoom(null);
    setCreatedInvite(null);
    setError('');
  }, [setError]);

  const onRoomMetadataSaved = useCallback((updated: RoomMetadataUpdate['room']) => {
    setSelectedRoom((current) => current?.id === updated.id
      ? { ...current, name: updated.name, description: updated.description }
      : current);
    setRooms((current) => current.map((room) => room.id === updated.id ? { ...room, name: updated.name } : room));
    setError('');
    setNotice('Room details saved.');
  }, [setError, setNotice]);

  const onRoomInviteRevoked = useCallback((inviteId: string) => {
    if (createdInvite?.id.toLowerCase() !== inviteId.toLowerCase()) return;
    setCreatedInvite(null);
    setCopyState('idle');
  }, [createdInvite?.id]);

  return {
    rooms,
    roomsLoading,
    roomsError,
    selectedRoom,
    roomLoading,
    roomName,
    inviteInput,
    createdInvite,
    copyState,
    setRoomName,
    setInviteInput,
    loadRooms,
    openRoom,
    createRoom,
    joinRoom,
    createInvite,
    copyInvite,
    leaveRoom,
    removeRoomMember,
    setRoomLocked,
    setRoomCapacity,
    transferRoomOwnership,
    onRoomInviteRevoked,
    resetRooms,
    clearSelectedRoom,
    backToRooms,
    onRoomMetadataSaved,
  };
}

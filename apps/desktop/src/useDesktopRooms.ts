import { useCallback, useEffect, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { DesktopAction, RoomDetail, RoomSummary } from './desktop-contracts';
import { useDesktopRoomCapacity } from './useDesktopRoomCapacity';
import { useDesktopRoomPassword } from './useDesktopRoomPassword';
import { useDesktopRoomOwnership } from './useDesktopRoomOwnership';
import type { RoomMetadataUpdate } from './desktop-room-metadata';
import { listDesktopRooms } from './desktop-room-directory';
import { useDesktopRoomFavorites } from './useDesktopRoomFavorites';
import { useDesktopRoomInviteCreation } from './useDesktopRoomInviteCreation';
import { useDesktopRoomAccessActions } from './useDesktopRoomAccessActions';
import { useDesktopRoomMemberModeration } from './useDesktopRoomMemberModeration';

type DesktopRoomsOptions = {
  userId: string | null;
  setAction: Dispatch<SetStateAction<DesktopAction>>;
  setError: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string>>;
  showRoomsView: () => void;
  readableError(error: unknown): string;
};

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
  const roomListRequest = useRef(0);
  const roomDetailRequest = useRef(0);
  const roomInvites = useDesktopRoomInviteCreation({ selectedRoom, setAction, setError, setNotice, readableError });
  const roomMemberModeration = useDesktopRoomMemberModeration({
    selectedRoom,
    setSelectedRoom,
    setRooms,
    setAction,
    setError,
    setNotice,
    readableError,
  });
  const roomAccess = useDesktopRoomAccessActions({
    selectedRoom,
    setSelectedRoom,
    setAction,
    setError,
    setNotice,
    readableError,
  });
  const roomFavorites = useDesktopRoomFavorites({
    setRooms,
    setSelectedRoom,
    setError,
    setNotice,
    readableError,
  });
  const setRoomCapacity = useDesktopRoomCapacity({
    selectedRoom,
    setSelectedRoom,
    setRooms,
    setAction,
    setError,
    setNotice,
    readableError,
  });
  const setRoomPassword = useDesktopRoomPassword({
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
    roomInvites.reset();
    setRoomsLoading(false);
    setRoomLoading(false);
  }, [roomInvites.reset]);

  const loadRooms = useCallback(async () => {
    const requestVersion = ++roomListRequest.current;
    setRoomsLoading(true);
    setRoomsError('');
    try {
      const listedRooms = await listDesktopRooms();
      if (roomListRequest.current === requestVersion) setRooms(listedRooms);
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
    roomInvites.reset();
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
  }, [readableError, roomInvites.reset, setError, setNotice, showRoomsView]);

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

  const leaveRoom = useCallback(async () => {
    if (!selectedRoom || selectedRoom.role === 'owner') return;
    setAction('leave-room');
    setError('');
    setNotice('');
    try {
      await invoke('desktop_leave_room', { roomId: selectedRoom.id });
      setSelectedRoom(null);
      roomInvites.reset();
      await loadRooms();
      setNotice('You left the room.');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  }, [loadRooms, readableError, roomInvites.reset, selectedRoom, setAction, setError, setNotice]);

  const clearSelectedRoom = useCallback(() => {
    setSelectedRoom(null);
    roomInvites.reset();
  }, [roomInvites.reset]);
  const backToRooms = useCallback(() => {
    setSelectedRoom(null);
    roomInvites.reset();
    setError('');
  }, [roomInvites.reset, setError]);

  const onRoomMetadataSaved = useCallback((updated: RoomMetadataUpdate['room']) => {
    setSelectedRoom((current) => current?.id === updated.id
      ? { ...current, name: updated.name, description: updated.description }
      : current);
    setRooms((current) => current.map((room) => room.id === updated.id ? { ...room, name: updated.name } : room));
    setError('');
    setNotice('Room details saved.');
  }, [setError, setNotice]);

  return {
    rooms,
    roomsLoading,
    roomsError,
    selectedRoom,
    roomLoading,
    roomName,
    createdInvite: roomInvites.createdInvite,
    copyState: roomInvites.copyState,
    setRoomName,
    loadRooms,
    openRoom,
    createRoom,
    createInvite: roomInvites.createInvite,
    copyInvite: roomInvites.copyInvite,
    leaveRoom,
    removeRoomMember: roomMemberModeration.removeRoomMember,
    banRoomMember: roomMemberModeration.banRoomMember,
    setRoomLocked: roomAccess.setRoomLocked,
    setRoomCapacity,
    setRoomPassword,
    transferRoomOwnership,
    onRoomInviteRevoked: roomInvites.onInviteRevoked,
    resetRooms,
    clearSelectedRoom,
    backToRooms,
    onRoomMetadataSaved,
    pendingFavoriteRoomIds: roomFavorites.pendingRoomIds,
    setRoomFavorite: roomFavorites.setRoomFavorite,
  };
}

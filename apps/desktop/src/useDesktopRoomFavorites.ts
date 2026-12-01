import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { RoomDetail, RoomSummary } from './desktop-contracts';
import { updateDesktopRoomFavorite } from './desktop-room-favorites';

type RoomFavoriteOptions = {
  setRooms: Dispatch<SetStateAction<RoomSummary[]>>;
  setSelectedRoom: Dispatch<SetStateAction<RoomDetail | null>>;
  setError: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string>>;
  readableError(error: unknown): string;
};

function sortRoomFavorites(rooms: RoomSummary[]): RoomSummary[] {
  return [...rooms].sort((left, right) =>
    Number(right.isFavorite) - Number(left.isFavorite) ||
    Date.parse(right.createdAt) - Date.parse(left.createdAt) ||
    right.id.localeCompare(left.id));
}

export function useDesktopRoomFavorites({
  setRooms,
  setSelectedRoom,
  setError,
  setNotice,
  readableError,
}: RoomFavoriteOptions) {
  const [pendingRoomIds, setPendingRoomIds] = useState<ReadonlySet<string>>(() => new Set());
  const pendingRef = useRef(new Set<string>());

  const setRoomFavorite = useCallback(async (roomId: string, favorite: boolean) => {
    if (pendingRef.current.has(roomId)) return;
    pendingRef.current.add(roomId);
    setPendingRoomIds(new Set(pendingRef.current));
    setError('');
    setNotice('');
    try {
      const updated = await updateDesktopRoomFavorite(roomId, favorite);
      setRooms((current) => sortRoomFavorites(current.map((room) =>
        room.id === updated.id ? { ...room, ...updated } : room)));
      setSelectedRoom((current) => current?.id === updated.id
        ? { ...current, ...updated }
        : current);
      setNotice(favorite ? 'Room added to favorites.' : 'Room removed from favorites.');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      pendingRef.current.delete(roomId);
      setPendingRoomIds(new Set(pendingRef.current));
    }
  }, [readableError, setError, setNotice, setRooms, setSelectedRoom]);

  return { pendingRoomIds, setRoomFavorite };
}

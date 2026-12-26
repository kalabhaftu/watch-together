import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { readRoomDetails, type RoomDetails } from '../../room-contracts';
import { roomRequest, RoomRequestError } from '../../room-request';

export type RoomDetailState = 'loading' | 'ready' | 'signed-out' | 'unavailable';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function requestRoomDetails(roomId: string): Promise<RoomDetails> {
  const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}`, 'GET');
  const room = readRoomDetails(result);
  if (!room || room.room.id.toLowerCase() !== roomId.toLowerCase()) {
    throw new RoomRequestError('The room service returned an unexpected response.', 502);
  }
  return room;
}

export function useRoomDetails(roomId: string) {
  const [state, setState] = useState<RoomDetailState>('loading');
  const [details, setRoomDetails] = useState<RoomDetails | null>(null);
  const [error, setError] = useState('');
  const requestRevision = useRef(0);
  // A successful local mutation must not be overwritten by an older refresh.
  const setDetails: Dispatch<SetStateAction<RoomDetails | null>> = useCallback((update) => {
    requestRevision.current += 1;
    setRoomDetails(update);
  }, []);

  const loadRoom = useCallback(async () => {
    const revision = ++requestRevision.current;
    if (!UUID_PATTERN.test(roomId)) {
      setRoomDetails(null);
      setState('unavailable');
      setError('This room link is invalid.');
      return;
    }
    setState('loading');
    setRoomDetails(null);
    setError('');
    try {
      const room = await requestRoomDetails(roomId);
      if (revision !== requestRevision.current) return;
      setRoomDetails(room);
      setState('ready');
    } catch (cause) {
      if (revision !== requestRevision.current) return;
      setRoomDetails(null);
      if (cause instanceof RoomRequestError && cause.status === 401) {
        setState('signed-out');
        return;
      }
      setState('unavailable');
      setError(cause instanceof RoomRequestError ? cause.message : 'Could not load this room.');
    }
  }, [roomId]);

  const refreshRoom = useCallback(async () => {
    if (!UUID_PATTERN.test(roomId)) return;
    const revision = ++requestRevision.current;
    try {
      const room = await requestRoomDetails(roomId);
      if (revision !== requestRevision.current) return;
      setRoomDetails(room);
      setState('ready');
    } catch (cause) {
      if (revision !== requestRevision.current) return;
      if (cause instanceof RoomRequestError && cause.status === 404) {
        setRoomDetails(null);
        setState('unavailable');
        setError('This room is no longer available to you.');
      }
    }
  }, [roomId]);

  useEffect(() => {
    void loadRoom();
    return () => { requestRevision.current += 1; };
  }, [loadRoom]);

  return { state, details, setDetails, error, loadRoom, refreshRoom };
}

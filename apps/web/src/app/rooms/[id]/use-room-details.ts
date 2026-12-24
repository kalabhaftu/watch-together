import { useCallback, useEffect, useState } from 'react';
import { readRoomDetails, type RoomDetails } from '../../room-contracts';
import { roomRequest, RoomRequestError } from '../../room-request';

export type RoomDetailState = 'loading' | 'ready' | 'signed-out' | 'unavailable';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function useRoomDetails(roomId: string) {
  const [state, setState] = useState<RoomDetailState>('loading');
  const [details, setDetails] = useState<RoomDetails | null>(null);
  const [error, setError] = useState('');

  const loadRoom = useCallback(async () => {
    if (!UUID_PATTERN.test(roomId)) {
      setDetails(null);
      setState('unavailable');
      setError('This room link is invalid.');
      return;
    }
    setState('loading');
    setDetails(null);
    setError('');
    try {
      const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}`, 'GET');
      const room = readRoomDetails(result);
      if (!room) throw new RoomRequestError('The room service returned an unexpected response.', 502);
      setDetails(room);
      setState('ready');
    } catch (cause) {
      setDetails(null);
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
    try {
      const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}`, 'GET');
      const room = readRoomDetails(result);
      if (room) {
        setDetails(room);
        setState('ready');
      }
    } catch (cause) {
      if (cause instanceof RoomRequestError && cause.status === 404) {
        setDetails(null);
        setState('unavailable');
        setError('This room is no longer available to you.');
      }
    }
  }, [roomId]);

  useEffect(() => { void loadRoom(); }, [loadRoom]);

  return { state, details, setDetails, error, loadRoom, refreshRoom };
}

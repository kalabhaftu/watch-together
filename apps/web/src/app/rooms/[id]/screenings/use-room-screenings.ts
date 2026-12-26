'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CreateScreeningRequest, Screening, ScreeningRsvp } from '../../../../../../../packages/contracts/scheduled-screenings';
import { readRoomFromResponse, type RoomSummary } from '../../../room-contracts';
import { roomRequest, RoomRequestError } from '../../../room-request';
import {
  cancelRoomScreening,
  createRoomScreening,
  loadRoomScreenings,
  respondToRoomScreening,
} from '../../scheduled-screenings-client';

type ScreeningsState = {
  room: RoomSummary | null;
  screenings: Screening[];
  loading: boolean;
  busy: boolean;
  error: string;
  notice: string;
};

function errorMessage(error: unknown): string {
  if (error instanceof RoomRequestError) {
    if (error.status === 401) return 'Sign in again to view room screenings.';
    if (error.status === 403 || error.status === 404) return 'This room or screening is no longer available.';
    return error.message;
  }
  return 'Could not load or update screenings. Try again.';
}

function sortScreenings(screenings: Screening[]): Screening[] {
  return screenings
    .filter((screening) => screening.status === 'scheduled')
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id));
}

export function useRoomScreenings(roomId: string) {
  const [state, setState] = useState<ScreeningsState>({
    room: null, screenings: [], loading: true, busy: false, error: '', notice: '',
  });
  const revision = useRef(0);
  const actionPending = useRef(false);

  const refresh = useCallback(async () => {
    if (actionPending.current) return;
    const current = ++revision.current;
    setState((previous) => ({ ...previous, loading: true, error: '', notice: '' }));
    try {
      const [roomResponse, screenings] = await Promise.all([
        roomRequest(`/api/rooms/${encodeURIComponent(roomId)}`, 'GET'),
        loadRoomScreenings(roomId),
      ]);
      const room = readRoomFromResponse(roomResponse);
      if (!room || room.id.toLowerCase() !== roomId.toLowerCase()) {
        throw new RoomRequestError('The room service returned an unexpected response.', 502);
      }
      if (current !== revision.current) return;
      setState({ room, screenings: sortScreenings(screenings), loading: false, busy: false, error: '', notice: '' });
    } catch (error) {
      if (current !== revision.current) return;
      setState({ room: null, screenings: [], loading: false, busy: false, error: errorMessage(error), notice: '' });
    }
  }, [roomId]);

  useEffect(() => {
    void refresh();
    return () => { revision.current += 1; };
  }, [refresh]);

  async function mutate(operation: () => Promise<Screening>, notice: string): Promise<boolean> {
    if (actionPending.current) return false;
    actionPending.current = true;
    const current = ++revision.current;
    setState((previous) => ({ ...previous, busy: true, error: '', notice: '' }));
    try {
      const result = await operation();
      if (current !== revision.current) return false;
      setState((previous) => ({
        ...previous,
        screenings: sortScreenings([...previous.screenings.filter((item) => item.id !== result.id), result]),
        busy: false, notice,
      }));
      return true;
    } catch (error) {
      if (current !== revision.current) return false;
      const lostAccess = error instanceof RoomRequestError && (error.status === 401 || error.status === 403 || error.status === 404);
      setState((previous) => ({
        ...previous,
        ...(lostAccess ? { room: null, screenings: [] } : {}),
        busy: false, error: errorMessage(error),
      }));
      return false;
    } finally {
      actionPending.current = false;
    }
  }

  return {
    ...state,
    refresh,
    create: (input: CreateScreeningRequest) => mutate(() => createRoomScreening(roomId, input), 'Screening created.'),
    respond: (id: string, response: ScreeningRsvp) =>
      mutate(() => respondToRoomScreening(roomId, id, response), 'RSVP updated.'),
    cancel: (id: string) => mutate(() => cancelRoomScreening(roomId, id), 'Screening cancelled.'),
  };
}

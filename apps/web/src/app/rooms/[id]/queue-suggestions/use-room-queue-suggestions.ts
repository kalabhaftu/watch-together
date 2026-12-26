'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CreateRoomQueueSuggestionRequest, RoomQueueSuggestion } from '../../../../../../../packages/contracts/room-queue-suggestions';
import { readRoomDetails, type RoomMember, type RoomSummary } from '../../../room-contracts';
import { roomRequest, RoomRequestError } from '../../../room-request';
import {
  approveRoomQueueSuggestion,
  createRoomQueueSuggestion,
  loadRoomQueueSuggestions,
  removeRoomQueueSuggestion,
} from '../../room-queue-suggestions-client';

type SuggestionState = {
  room: RoomSummary | null;
  members: RoomMember[];
  suggestions: RoomQueueSuggestion[];
  loading: boolean;
  busy: boolean;
  error: string;
  notice: string;
};

function errorMessage(error: unknown): string {
  if (error instanceof RoomRequestError) {
    if (error.status === 401) return 'Sign in again to view queue suggestions.';
    if (error.status === 403 || error.status === 404) return 'This room or suggestion is no longer available.';
    return error.message;
  }
  return 'Could not load or update queue suggestions. Try again.';
}

export function useRoomQueueSuggestions(roomId: string) {
  const [state, setState] = useState<SuggestionState>({
    room: null, members: [], suggestions: [], loading: true, busy: false, error: '', notice: '',
  });
  const revision = useRef(0);
  const actionPending = useRef(false);

  const refresh = useCallback(async () => {
    if (actionPending.current) return;
    const current = ++revision.current;
    setState((previous) => ({ ...previous, loading: true, error: '', notice: '' }));
    try {
      const [roomResponse, suggestions] = await Promise.all([
        roomRequest(`/api/rooms/${encodeURIComponent(roomId)}`, 'GET'),
        loadRoomQueueSuggestions(roomId),
      ]);
      const details = readRoomDetails(roomResponse);
      if (!details || details.room.id.toLowerCase() !== roomId.toLowerCase()) {
        throw new RoomRequestError('The room service returned an unexpected response.', 502);
      }
      if (current === revision.current) {
        setState({ room: details.room, members: details.members, suggestions, loading: false, busy: false, error: '', notice: '' });
      }
    } catch (error) {
      if (current === revision.current) {
        setState({ room: null, members: [], suggestions: [], loading: false, busy: false, error: errorMessage(error), notice: '' });
      }
    }
  }, [roomId]);

  useEffect(() => {
    void refresh();
    return () => { revision.current += 1; };
  }, [refresh]);

  async function mutate(
    operation: () => Promise<RoomQueueSuggestion | null>,
    notice: string,
    removedId?: string,
  ): Promise<boolean> {
    if (actionPending.current) return false;
    actionPending.current = true;
    const current = ++revision.current;
    setState((previous) => ({ ...previous, busy: true, error: '', notice: '' }));
    try {
      const result = await operation();
      if (current !== revision.current) return false;
      setState((previous) => ({
        ...previous,
        suggestions: result
          ? [result, ...previous.suggestions.filter((item) => item.id !== result.id)]
          : previous.suggestions.filter((item) => item.id !== removedId),
        busy: false, notice,
      }));
      return true;
    } catch (error) {
      if (current !== revision.current) return false;
      const lostAccess = error instanceof RoomRequestError && (error.status === 401 || error.status === 404);
      setState((previous) => ({
        ...previous,
        ...(lostAccess ? { room: null, members: [], suggestions: [] } : {}),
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
    create: (input: CreateRoomQueueSuggestionRequest) =>
      mutate(() => createRoomQueueSuggestion(roomId, input), 'Suggestion added.'),
    remove: (id: string) =>
      mutate(async () => { await removeRoomQueueSuggestion(roomId, id); return null; }, 'Suggestion removed.', id),
    approve: (suggestion: RoomQueueSuggestion) =>
      mutate(async () => { await approveRoomQueueSuggestion(roomId, suggestion); return null; }, 'Added to the room queue.', suggestion.id),
  };
}

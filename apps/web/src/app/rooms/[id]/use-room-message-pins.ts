'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_ROOM_MESSAGE_PINS,
  readRoomMessagePinMutationResponse,
  readRoomMessagePinsResponse,
  type RoomMessagePin,
} from '../../../../../../packages/contracts/room-message-pins';
import { RoomRequestError, roomRequest } from '../../room-request';
import { useAutoDismiss } from './use-auto-dismiss';

function errorMessage(error: unknown, action: 'load' | 'pin' | 'unpin'): string {
  if (!(error instanceof RoomRequestError)) {
    return action === 'load'
      ? 'Pinned messages could not be loaded. Try again.'
      : `The message could not be ${action === 'pin' ? 'pinned' : 'unpinned'}. Try again.`;
  }
  if (error.status === 401) return 'Your sign-in expired. Sign in again to view pinned messages.';
  if (error.status === 403) return 'Only the current room owner can manage pinned messages.';
  if (error.status === 404) return 'The room or message is no longer available.';
  if (error.status === 429) return 'Too many requests. Try again shortly.';
  if (error.status === 409 && action === 'pin') return `This room already has ${MAX_ROOM_MESSAGE_PINS} pinned messages; remove one first.`;
  return error.message;
}

export function useRoomMessagePins({
  roomId,
  enabled,
  isOwner,
}: {
  roomId: string;
  enabled: boolean;
  isOwner: boolean;
}) {
  const [storedPins, setStoredPins] = useState<RoomMessagePin[]>([]);
  const [loading, setLoading] = useState(false);
  const [pendingMessageId, setPendingMessageId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const requestSequence = useRef(0);
  useAutoDismiss(error, () => setError(''), 8_000);
  const mutationPending = useRef(false);
  const mutationSequence = useRef(0);
  const roomIdRef = useRef(roomId);
  const enabledRef = useRef(enabled);
  roomIdRef.current = roomId;
  enabledRef.current = enabled;
  const pins = enabled ? storedPins : [];

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError('');
    try {
      const payload = await roomRequest(
        `/api/rooms/${encodeURIComponent(roomId)}/message-pins`,
        'GET',
      );
      const result = readRoomMessagePinsResponse(payload, roomId);
      if (!result) throw new RoomRequestError('The chat service returned an unexpected pinned-message response.', 502);
      if (requestSequence.current === sequence) setStoredPins(result.pins);
    } catch (cause) {
      if (requestSequence.current === sequence) {
        if (cause instanceof RoomRequestError && (cause.status === 401 || cause.status === 404)) setStoredPins([]);
        setError(errorMessage(cause, 'load'));
      }
    } finally {
      if (requestSequence.current === sequence) setLoading(false);
    }
  }, [enabled, roomId]);

  useEffect(() => {
    requestSequence.current += 1;
    mutationSequence.current += 1;
    mutationPending.current = false;
    setStoredPins([]);
    setPendingMessageId(null);
    setError('');
    setLoading(false);
    if (!enabled) return;
    void refresh();
    return () => { requestSequence.current += 1; };
  }, [enabled, refresh, roomId]);

  const setPinned = useCallback(async (messageId: string, pinned: boolean) => {
    if (!enabled || !isOwner || mutationPending.current) return;
    const sequence = ++mutationSequence.current;
    const selectedRoomId = roomId;
    const isCurrent = () => mutationSequence.current === sequence &&
      roomIdRef.current === selectedRoomId && enabledRef.current;
    mutationPending.current = true;
    setPendingMessageId(messageId);
    setError('');
    try {
      const payload = await roomRequest(
        `/api/rooms/${encodeURIComponent(roomId)}/message-pins/${encodeURIComponent(messageId)}`,
        pinned ? 'POST' : 'DELETE',
      );
      const result = readRoomMessagePinMutationResponse(payload, messageId, pinned);
      if (!result) throw new RoomRequestError('The chat service returned an unexpected pin response.', 502);
      if (!isCurrent()) return;
      await refresh();
    } catch (cause) {
      if (isCurrent()) setError(errorMessage(cause, pinned ? 'pin' : 'unpin'));
    } finally {
      if (isCurrent()) {
        mutationPending.current = false;
        setPendingMessageId(null);
      }
    }
  }, [enabled, isOwner, refresh, roomId]);

  return { pins, loading, pendingMessageId, error, refresh, setPinned };
}

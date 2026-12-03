import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { RoomMessage } from './useDesktopRoomChatHistory';

function chatErrorMessage(cause: unknown): string {
  if (typeof cause === 'string') return cause;
  if (cause instanceof Error && cause.message) return cause.message;
  if (typeof cause === 'object' && cause !== null && 'message' in cause && typeof cause.message === 'string') {
    return cause.message;
  }
  return 'The chat service could not complete the request.';
}

export function useDesktopRoomChatSend({
  roomId,
  setError,
  onMessageCreated,
}: {
  roomId: string;
  setError(message: string): void;
  onMessageCreated(message: RoomMessage): void;
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const sendingRoomRef = useRef<string | null>(null);
  const requestRevisionRef = useRef(0);
  const currentRoomIdRef = useRef(roomId);
  currentRoomIdRef.current = roomId;

  useEffect(() => {
    requestRevisionRef.current += 1;
    sendingRoomRef.current = null;
    setSending(false);
    setDraft('');
  }, [roomId]);

  const sendMessage = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const content = draft;
    const characterCount = Array.from(content).length;
    const targetRoomId = roomId;
    if (!content.trim() || characterCount > 2_000 || content.includes('\0') || sendingRoomRef.current === targetRoomId) return;

    const requestRevision = ++requestRevisionRef.current;
    sendingRoomRef.current = targetRoomId;
    setSending(true);
    setError('');
    try {
      const result = await invoke<{ message: RoomMessage }>('desktop_post_room_message', { roomId: targetRoomId, content });
      if (currentRoomIdRef.current !== targetRoomId || requestRevisionRef.current !== requestRevision) return;
      if (!result?.message || typeof result.message.roomId !== 'string' || result.message.roomId.toLowerCase() !== targetRoomId.toLowerCase()) {
        throw new Error('The chat service returned an invalid message.');
      }
      onMessageCreated(result.message);
      setDraft('');
      setError('');
    } catch (cause) {
      if (currentRoomIdRef.current === targetRoomId && requestRevisionRef.current === requestRevision) {
        setError(chatErrorMessage(cause));
      }
    } finally {
      if (currentRoomIdRef.current === targetRoomId && requestRevisionRef.current === requestRevision) {
        sendingRoomRef.current = null;
        setSending(false);
      }
    }
  }, [draft, onMessageCreated, roomId, setError]);

  const count = Array.from(draft).length;
  const isValidDraft = draft.trim().length > 0 && count <= 2_000 && !draft.includes('\0');

  return { draft, setDraft, sending, count, isValidDraft, sendMessage };
}

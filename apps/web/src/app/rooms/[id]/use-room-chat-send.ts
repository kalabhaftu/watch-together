'use client';

import { useCallback, useState, type ChangeEvent, type FormEvent } from 'react';
import { roomRequest, RoomRequestError } from '../../room-request';
import { readCreatedMessage, type ChatMessage } from './room-chat-contracts';

export function useRoomChatSend({
  roomId,
  disabled,
  onMessageCreated,
  onRequestError,
  onClearMessage,
  refresh,
}: {
  roomId: string;
  disabled: boolean;
  onMessageCreated(message: ChatMessage): void;
  onRequestError(error: unknown, fallback: string): void;
  onClearMessage(): void;
  refresh(): Promise<void>;
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const onDraftChange = useCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    const chars = Array.from(event.currentTarget.value);
    setDraft(chars.length > 2_000 ? chars.slice(0, 2_000).join('') : event.currentTarget.value);
  }, []);

  const sendMessage = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || sending || disabled) return;
    setSending(true);
    onClearMessage();
    try {
      const result = await roomRequest('/api/rooms/' + encodeURIComponent(roomId) + '/messages', 'POST', { content });
      const created = readCreatedMessage(result, roomId);
      if (!created) throw new RoomRequestError('The chat service returned an unexpected response.', 502);
      onMessageCreated(created);
      setDraft('');
      // The POST response has no opaque delta cursor, so reconcile it through message history.
      void refresh();
    } catch (error) {
      onRequestError(error, 'Message could not be sent. Try again.');
    } finally {
      setSending(false);
    }
  }, [disabled, draft, onClearMessage, onMessageCreated, onRequestError, refresh, roomId, sending]);

  return { draft, sending, onDraftChange, sendMessage };
}

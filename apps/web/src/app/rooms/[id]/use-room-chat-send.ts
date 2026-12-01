'use client';

import { useCallback, useState, type ChangeEvent, type FormEvent } from 'react';
import { MAX_ROOM_MESSAGE_LENGTH } from '../../../../../../packages/contracts/room-messages';

export function useRoomChatSend({
  disabled,
  enqueue,
  onRequestError,
  onClearMessage,
}: {
  disabled: boolean;
  enqueue(content: string): Promise<void>;
  onRequestError(error: unknown, fallback: string): void;
  onClearMessage(): void;
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const onDraftChange = useCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    const chars = Array.from(event.currentTarget.value);
    setDraft(chars.length > MAX_ROOM_MESSAGE_LENGTH ? chars.slice(0, MAX_ROOM_MESSAGE_LENGTH).join('') : event.currentTarget.value);
  }, []);

  const sendMessage = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || sending || disabled) return;
    setSending(true);
    try {
      await enqueue(content);
      onClearMessage();
      setDraft('');
    } catch (error) {
      onRequestError(error, error instanceof Error ? error.message : 'Message could not be queued. Try again.');
    } finally {
      setSending(false);
    }
  }, [disabled, draft, enqueue, onClearMessage, onRequestError, sending]);

  return { draft, sending, onDraftChange, sendMessage };
}

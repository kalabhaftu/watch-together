'use client';

import { useCallback, useState, type ChangeEvent, type FormEvent } from 'react';
import { MAX_ROOM_MESSAGE_LENGTH } from '../../../../../../packages/contracts/room-messages';
import type { ChatMessage } from './room-chat-contracts';

export function useRoomChatSend({
  roomId,
  disabled,
  enqueue,
  onRequestError,
  onClearMessage,
}: {
  roomId: string;
  disabled: boolean;
  enqueue(content: string, replyToMessageId?: string): Promise<void>;
  onRequestError(error: unknown, fallback: string): void;
  onClearMessage(): void;
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replySelection, setReplySelection] = useState<{ roomId: string; message: ChatMessage } | null>(null);
  const replyTarget = replySelection?.roomId === roomId ? replySelection.message : null;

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
      await enqueue(content, replyTarget?.id);
      onClearMessage();
      setDraft('');
      setReplySelection(null);
    } catch (error) {
      onRequestError(error, error instanceof Error ? error.message : 'Message could not be queued. Try again.');
    } finally {
      setSending(false);
    }
  }, [disabled, draft, enqueue, onClearMessage, onRequestError, replyTarget, sending]);

  const startReply = useCallback((message: ChatMessage) => {
    if (!message.deletedAt && !disabled) setReplySelection({ roomId, message });
  }, [disabled, roomId]);

  const cancelReply = useCallback(() => setReplySelection(null), []);

  return { draft, sending, replyTarget, startReply, cancelReply, onDraftChange, sendMessage };
}

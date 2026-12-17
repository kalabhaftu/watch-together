'use client';

import { useCallback, useState, type ChangeEvent, type FormEvent } from 'react';
import { MAX_ROOM_MESSAGE_LENGTH } from '../../../../../../packages/contracts/room-messages';
import type { MessageAttachment } from '../../../../../../packages/contracts/message-attachments';
import type { ChatMessage } from './room-chat-contracts';

export function useRoomChatSend({
  roomId,
  disabled,
  hasAttachments,
  enqueue,
  uploadAttachments,
  clearAttachments,
  onRequestError,
  onClearMessage,
}: {
  roomId: string;
  disabled: boolean;
  hasAttachments: boolean;
  enqueue(content: string, replyToMessageId?: string, attachments?: readonly MessageAttachment[]): Promise<void>;
  uploadAttachments(): Promise<MessageAttachment[]>;
  clearAttachments(): void;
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
    if ((!content && !hasAttachments) || sending || disabled) return;
    setSending(true);
    try {
      const attachments = await uploadAttachments();
      if (!content && attachments.length === 0) return;
      await enqueue(content, replyTarget?.id, attachments);
      onClearMessage();
      setDraft('');
      setReplySelection(null);
      clearAttachments();
    } catch (error) {
      onRequestError(error, error instanceof Error ? error.message : 'Message could not be queued. Try again.');
    } finally {
      setSending(false);
    }
  }, [clearAttachments, disabled, draft, enqueue, hasAttachments, onClearMessage, onRequestError, replyTarget, sending, uploadAttachments]);

  const startReply = useCallback((message: ChatMessage) => {
    if (!message.deletedAt && !disabled) setReplySelection({ roomId, message });
  }, [disabled, roomId]);

  const cancelReply = useCallback(() => setReplySelection(null), []);

  return { draft, sending, replyTarget, startReply, cancelReply, onDraftChange, sendMessage };
}

'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { MAX_ROOM_MESSAGE_LENGTH } from '../../../../../../packages/contracts/room-messages';
import type { MessageAttachment } from '../../../../../../packages/contracts/message-attachments';
import type { ChatMessage } from './room-chat-contracts';

export function useRoomChatSend({
  roomId,
  disabled,
  hasAttachments,
  playbackAvailable,
  enqueue,
  uploadAttachments,
  clearAttachments,
  onRequestError,
  onClearMessage,
}: {
  roomId: string;
  disabled: boolean;
  hasAttachments: boolean;
  playbackAvailable: boolean;
  enqueue(content: string, replyToMessageId?: string, attachments?: readonly MessageAttachment[], includePlaybackTime?: boolean): Promise<void>;
  uploadAttachments(): Promise<MessageAttachment[]>;
  clearAttachments(): void;
  onRequestError(error: unknown, fallback: string): void;
  onClearMessage(): void;
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [includePlaybackTime, setIncludePlaybackTime] = useState(false);
  useEffect(() => {
    if (!playbackAvailable) setIncludePlaybackTime(false);
  }, [playbackAvailable]);
  const [replySelection, setReplySelection] = useState<{ roomId: string; message: ChatMessage } | null>(null);
  const replyTarget = replySelection?.roomId === roomId ? replySelection.message : null;

  const onDraftChange = useCallback((value: string) => {
    const chars = Array.from(value);
    setDraft(chars.length > MAX_ROOM_MESSAGE_LENGTH ? chars.slice(0, MAX_ROOM_MESSAGE_LENGTH).join('') : value);
  }, []);

  const sendMessage = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const content = draft.trim();
    if ((!content && !hasAttachments) || sending || disabled) return;
    setSending(true);
    try {
      const attachments = await uploadAttachments();
      if (!content && attachments.length === 0) return;
      await enqueue(content, replyTarget?.id, attachments, includePlaybackTime && playbackAvailable);
      onClearMessage();
      setDraft('');
      setReplySelection(null);
      setIncludePlaybackTime(false);
      clearAttachments();
    } catch (error) {
      onRequestError(error, error instanceof Error ? error.message : 'Message could not be queued. Try again.');
    } finally {
      setSending(false);
    }
  }, [clearAttachments, disabled, draft, enqueue, hasAttachments, includePlaybackTime, onClearMessage, onRequestError, playbackAvailable, replyTarget, sending, uploadAttachments]);

  const startReply = useCallback((message: ChatMessage) => {
    if (!message.deletedAt && !disabled) setReplySelection({ roomId, message });
  }, [disabled, roomId]);

  const cancelReply = useCallback(() => setReplySelection(null), []);

  return { draft, sending, replyTarget, includePlaybackTime: includePlaybackTime && playbackAvailable,
    setIncludePlaybackTime, startReply, cancelReply, onDraftChange, sendMessage };
}

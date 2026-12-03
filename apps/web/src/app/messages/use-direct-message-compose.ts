'use client';

import { useCallback, useState, type ChangeEvent, type FormEvent } from 'react';
import { MAX_DIRECT_MESSAGE_LENGTH, type DirectMessage } from '../../../../../packages/contracts/direct-messages';

export function useDirectMessageCompose({
  conversationId,
  messages,
  disabled,
  enqueue,
  setFeedback,
}: {
  conversationId: string | null;
  messages: readonly DirectMessage[];
  disabled: boolean;
  enqueue(content: string, replyToMessageId?: string): Promise<void>;
  setFeedback(message: string): void;
}) {
  const [draft, setDraft] = useState('');
  const [queueing, setQueueing] = useState(false);
  const [replySelection, setReplySelection] = useState<{ conversationId: string; messageId: string } | null>(null);
  const replyTarget = replySelection?.conversationId === conversationId
    ? messages.find((message) => message.id === replySelection.messageId && message.deletedAt === null) ?? null
    : null;
  const replyTargetId = replyTarget?.id;

  const onDraftChange = useCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    const value = event.currentTarget.value;
    if (value.includes('\u0000')) {
      setFeedback('Messages cannot contain NUL characters.');
      return;
    }
    setFeedback('');
    const chars = Array.from(value);
    setDraft(chars.length > MAX_DIRECT_MESSAGE_LENGTH ? chars.slice(0, MAX_DIRECT_MESSAGE_LENGTH).join('') : value);
  }, [setFeedback]);

  const sendMessage = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || queueing || disabled || content.includes('\u0000')) return;
    setQueueing(true);
    setFeedback('');
    try {
      await enqueue(content, replyTargetId);
      setDraft('');
      setReplySelection(null);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Message could not be queued. Try again.');
    } finally {
      setQueueing(false);
    }
  }, [disabled, draft, enqueue, queueing, replyTargetId, setFeedback]);

  const startReply = useCallback((message: DirectMessage) => {
    if (!disabled && conversationId && !message.deletedAt && message.conversationId === conversationId) {
      setReplySelection({ conversationId, messageId: message.id });
    }
  }, [conversationId, disabled]);

  const cancelReply = useCallback(() => setReplySelection(null), []);

  return { draft, queueing, replyTarget, startReply, cancelReply, onDraftChange, sendMessage };
}

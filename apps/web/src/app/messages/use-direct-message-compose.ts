'use client';

import { useCallback, useState, type ChangeEvent, type FormEvent } from 'react';
import { MAX_DIRECT_MESSAGE_LENGTH } from '../../../../../packages/contracts/direct-messages';

export function useDirectMessageCompose({
  disabled,
  enqueue,
  setFeedback,
}: {
  disabled: boolean;
  enqueue(content: string): Promise<void>;
  setFeedback(message: string): void;
}) {
  const [draft, setDraft] = useState('');
  const [queueing, setQueueing] = useState(false);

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
      await enqueue(content);
      setDraft('');
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Message could not be queued. Try again.');
    } finally {
      setQueueing(false);
    }
  }, [disabled, draft, enqueue, queueing, setFeedback]);

  return { draft, queueing, onDraftChange, sendMessage };
}

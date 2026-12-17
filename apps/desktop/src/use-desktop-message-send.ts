import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { MAX_DIRECT_MESSAGE_LENGTH } from '../../../packages/contracts/direct-messages';
import type { MessageAttachment } from '../../../packages/contracts/message-attachments';
import { readableDirectMessageError } from './desktop-direct-message-utils';

export function useDesktopMessageSend({
  selectedId,
  disabled,
  enqueue,
  replyToMessageId,
  replyUnavailable,
  clearReply,
  setThreadFeedback,
  hasAttachments,
  uploadAttachments,
  clearAttachments,
}: {
  selectedId: string | null;
  disabled: boolean;
  enqueue(content: string, replyToMessageId: string | null, attachments?: readonly MessageAttachment[]): Promise<void>;
  replyToMessageId: string | null;
  replyUnavailable: boolean;
  clearReply(): void;
  setThreadFeedback(message: string): void;
  hasAttachments: boolean;
  uploadAttachments(): Promise<MessageAttachment[]>;
  clearAttachments(): void;
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;

  useEffect(() => {
    if (disabled) setDraft('');
  }, [disabled]);

  const clearDraft = useCallback(() => setDraft(''), []);
  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const conversationId = selectedId;
    const content = draft.trim();
    if (disabled || replyUnavailable || !conversationId || sending) return;
    if (!content && !hasAttachments) {
      setThreadFeedback('Write a message or attach at least one file.');
      return;
    }
    if (Array.from(content).length > MAX_DIRECT_MESSAGE_LENGTH || content.includes('\0')) {
      setThreadFeedback('Write a valid message before sending.');
      return;
    }
    setSending(true);
    setThreadFeedback('');
    try {
      const attachments = await uploadAttachments();
      if (!content && attachments.length === 0) {
        setThreadFeedback('Write a message or attach at least one file.');
        return;
      }
      await enqueue(content, replyToMessageId, attachments);
      clearAttachments();
      if (selectedIdRef.current !== conversationId) return;
      setDraft('');
      clearReply();
      setThreadFeedback('');
    } catch (error) {
      setThreadFeedback(readableDirectMessageError(error));
    } finally {
      setSending(false);
    }
  }

  return { draft, sending, setDraft, clearDraft, sendMessage };
}

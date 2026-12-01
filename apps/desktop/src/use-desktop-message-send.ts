import { useCallback, useRef, useState, type FormEvent } from 'react';
import { MAX_DIRECT_MESSAGE_LENGTH } from '../../../packages/contracts/direct-messages';
import { readableDirectMessageError } from './desktop-direct-message-utils';

export function useDesktopMessageSend({
  selectedId,
  enqueue,
  setThreadFeedback,
}: {
  selectedId: string | null;
  enqueue(content: string): Promise<void>;
  setThreadFeedback(message: string): void;
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;

  const clearDraft = useCallback(() => setDraft(''), []);
  const isValidDraft = draft.trim().length > 0 && Array.from(draft).length <= MAX_DIRECT_MESSAGE_LENGTH && !draft.includes('\0');

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const conversationId = selectedId;
    const content = draft.trim();
    if (!conversationId || !content || Array.from(content).length > MAX_DIRECT_MESSAGE_LENGTH || content.includes('\0') || sending) return;
    setSending(true);
    setThreadFeedback('');
    try {
      await enqueue(content);
      if (selectedIdRef.current !== conversationId) return;
      setDraft('');
      setThreadFeedback('');
    } catch (error) {
      setThreadFeedback(readableDirectMessageError(error));
    } finally {
      setSending(false);
    }
  }

  return { draft, sending, isValidDraft, setDraft, clearDraft, sendMessage };
}

import { invoke } from '@tauri-apps/api/core';
import { useCallback, useRef, useState, type FormEvent, type SetStateAction } from 'react';
import type { DirectMessage, DirectMessageSummary } from '../../../packages/contracts/direct-messages';
import { readableDirectMessageError } from './desktop-direct-message-utils';

export function useDesktopMessageSend({
  selectedId,
  addSentMessage,
  setConversations,
  setThreadFeedback,
}: {
  selectedId: string | null;
  addSentMessage(message: DirectMessage): void;
  setConversations(action: SetStateAction<DirectMessageSummary[]>): void;
  setThreadFeedback(message: string): void;
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;

  const clearDraft = useCallback(() => setDraft(''), []);
  const isValidDraft = draft.trim().length > 0 && Array.from(draft).length <= 2_000 && !draft.includes('\0');

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const conversationId = selectedId;
    const content = draft.trim();
    if (!conversationId || !content || Array.from(content).length > 2_000 || content.includes('\0') || sending) return;
    setSending(true);
    setThreadFeedback('');
    try {
      const result = await invoke<{ message: DirectMessage }>('desktop_post_direct_message', { conversationId, content });
      if (selectedIdRef.current !== conversationId) return;
      const created = result.message;
      addSentMessage(created);
      setDraft('');
      setThreadFeedback('');
      setConversations((current) => {
        const existing = current.find((entry) => entry.id === conversationId);
        if (!existing) return current;
        const updated = {
          ...existing,
          lastMessage: {
            id: created.id,
            senderId: created.sender.userId,
            content: Array.from(created.content).slice(0, 240).join(''),
            createdAt: created.createdAt,
            sequence: created.sequence,
          },
        };
        return [updated, ...current.filter((entry) => entry.id !== conversationId)];
      });
    } catch (error) {
      setThreadFeedback(readableDirectMessageError(error));
    } finally {
      setSending(false);
    }
  }

  return { draft, sending, isValidDraft, setDraft, clearDraft, sendMessage };
}

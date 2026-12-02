import { useCallback } from 'react';
import type { DirectMessage, DirectMessageSummary } from '../../../packages/contracts/direct-messages';
import type { SetStateAction } from 'react';
import type { DesktopMessageWorkspaceState } from './use-desktop-message-workspace';
import { useDesktopMessageHistory } from './use-desktop-message-history';
import { useDesktopMessageSend } from './use-desktop-message-send';
import { useDesktopDirectMessageOutbox } from './useDesktopDirectMessageOutbox';

export function useDesktopMessageThread({
  state,
  accountId,
  selectedId,
  setConversations,
  threadFeedback,
  setThreadFeedback,
}: {
  state: DesktopMessageWorkspaceState;
  accountId: string;
  selectedId: string | null;
  setConversations(action: SetStateAction<DirectMessageSummary[]>): void;
  threadFeedback: string;
  setThreadFeedback(message: string): void;
}) {
  const markConversationReadLocally = useCallback((conversationId: string) => {
    setConversations((current) => current.map((conversation) =>
      conversation.id.toLowerCase() === conversationId.toLowerCase() && conversation.unreadCount > 0
        ? { ...conversation, unreadCount: 0 }
        : conversation,
    ));
  }, [setConversations]);
  const history = useDesktopMessageHistory({
    state,
    selectedId,
    setThreadFeedback,
    onHistoryLoaded: markConversationReadLocally,
  });
  const outbox = useDesktopDirectMessageOutbox({
    accountId,
    conversationId: selectedId,
    onMessageCreated: (message: DirectMessage) => {
      history.addSentMessage(message);
      setThreadFeedback('');
      setConversations((current) => {
        const existing = current.find((entry) => entry.id.toLowerCase() === message.conversationId.toLowerCase());
        if (!existing) return current;
        const updated: DirectMessageSummary = {
          ...existing,
          lastMessage: {
            id: message.id,
            senderId: message.sender.userId,
            content: Array.from(message.content).slice(0, 240).join(''),
            createdAt: message.createdAt,
            sequence: message.sequence,
          },
        };
        return [updated, ...current.filter((entry) => entry.id.toLowerCase() !== message.conversationId.toLowerCase())];
      });
    },
  });
  const composer = useDesktopMessageSend({
    selectedId,
    enqueue: outbox.enqueue,
    setThreadFeedback,
  });
  return {
    messages: history.messages,
    pendingMessages: outbox.items,
    sendingMessageIds: outbox.sendingIds,
    outboxMessage: outbox.storageMessage,
    retryPendingMessage: outbox.retry,
    removePendingMessage: outbox.remove,
    loadingMessages: history.loadingMessages,
    historyUnavailable: history.historyUnavailable,
    loadingOlder: history.loadingOlder,
    olderCursor: history.olderCursor,
    newMessages: history.newMessages,
    lastUpdated: history.lastUpdated,
    syncing: history.syncing,
    messageListRef: history.messageListRef,
    loadOlder: history.loadOlder,
    setThreadReload: history.setThreadReload,
    setNewMessages: history.setNewMessages,
    draft: composer.draft,
    sending: composer.sending,
    isValidDraft: composer.isValidDraft,
    setDraft: composer.setDraft,
    sendMessage: composer.sendMessage,
    threadFeedback,
    clearDraft: composer.clearDraft,
  };
}

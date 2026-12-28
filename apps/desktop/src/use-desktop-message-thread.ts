import type { DirectMessage, DirectMessageSummary } from '../../../packages/contracts/direct-messages';
import { useDesktopMessageAttachments } from './useDesktopMessageAttachments';
import { useCallback, type Dispatch, type SetStateAction } from 'react';
import type { DesktopMessageWorkspaceState } from './use-desktop-message-workspace';
import { useDesktopMessageHistory } from './use-desktop-message-history';
import { useDesktopMessageSend } from './use-desktop-message-send';
import { useDesktopDirectMessageOutbox } from './useDesktopDirectMessageOutbox';
import { useDesktopDirectMessageTyping } from './use-desktop-direct-message-typing';
import { useDesktopDirectMessageMutations } from './useDesktopDirectMessageMutations';
import { useDesktopDirectMessageSearch } from './useDesktopDirectMessageSearch';
import { useDesktopDirectMessageReply } from './use-desktop-direct-message-reply';
import { useDesktopDirectMessageReactions } from './useDesktopDirectMessageReactions';
import { useDesktopDirectMessagePins } from './useDesktopDirectMessagePins';

export function useDesktopMessageThread({
  state,
  accountId,
  selectedId,
  peerDeleted,
  setConversations,
  markConversationRead,
  threadFeedback,
  setThreadFeedback,
}: {
  state: DesktopMessageWorkspaceState;
  accountId: string;
  selectedId: string | null;
  peerDeleted: boolean;
  setConversations(action: SetStateAction<DirectMessageSummary[]>): void;
  markConversationRead(conversationId: string): void;
  threadFeedback: string;
  setThreadFeedback: Dispatch<SetStateAction<string>>;
}) {
  const history = useDesktopMessageHistory({
    state,
    selectedId,
    setThreadFeedback,
    onHistoryLoaded: markConversationRead,
  });
  const reactions = useDesktopDirectMessageReactions({
    conversationId: selectedId,
    messages: history.messages,
    enabled: state === 'ready' && !history.loadingMessages && !peerDeleted,
  });
  const pins = useDesktopDirectMessagePins({
    accountId,
    conversationId: selectedId,
    enabled: state === 'ready' && !peerDeleted,
  });
  const onMessageChanged = useCallback((message: DirectMessage) => {
    history.replaceMessage(message);
    setConversations((current) => current.map((conversation) => {
      const lastMessage = conversation.lastMessage;
      if (conversation.id.toLowerCase() !== message.conversationId.toLowerCase() ||
        !lastMessage || lastMessage.id.toLowerCase() !== message.id.toLowerCase()) return conversation;
      return {
        ...conversation,
        lastMessage: {
          ...lastMessage,
          content: message.deletedAt ? '' : Array.from(message.content).slice(0, 240).join(''),
          attachmentCount: message.deletedAt ? 0 : message.attachments.length,
          editedAt: message.editedAt,
          deletedAt: message.deletedAt,
        },
      };
    }));
  }, [history.replaceMessage, setConversations]);
  const mutations = useDesktopDirectMessageMutations({
    accountId,
    conversationId: selectedId,
    disabled: state !== 'ready' || !selectedId || history.loadingMessages || peerDeleted,
    onMessageChanged,
    setThreadFeedback,
  });
  const search = useDesktopDirectMessageSearch({
    conversationId: selectedId,
    disabled: state !== 'ready' || !selectedId,
  });
  const reply = useDesktopDirectMessageReply({
    accountId,
    conversationId: selectedId,
    messages: history.messages,
    disabled: state !== 'ready' || !selectedId || history.loadingMessages || peerDeleted,
    loadingMessages: history.loadingMessages,
    historyUnavailable: history.historyUnavailable,
    setThreadFeedback,
  });
  const outbox = useDesktopDirectMessageOutbox({
    accountId,
    conversationId: selectedId,
    disabled: peerDeleted,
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
            editedAt: message.editedAt,
            deletedAt: message.deletedAt,
            attachmentCount: message.attachments.length,
          },
        };
        return [updated, ...current.filter((entry) => entry.id.toLowerCase() !== message.conversationId.toLowerCase())];
      });
    },
  });
  const attachments = useDesktopMessageAttachments({
    scope: { kind: 'conversation', id: selectedId ?? accountId },
    accountId,
  });
  const composer = useDesktopMessageSend({
    selectedId,
    disabled: peerDeleted,
    enqueue: (content: string, replyToMessageId: string | null, selected: Parameters<typeof outbox.enqueue>[2]) =>
      outbox.enqueue(content, replyToMessageId, selected),
    replyToMessageId: reply.replyToMessageId,
    replyUnavailable: reply.replyUnavailable,
    clearReply: reply.clearReply,
    setThreadFeedback,
    hasAttachments: attachments.items.length > 0,
    uploadAttachments: attachments.uploadSelected,
    clearAttachments: attachments.clear,
  });
  const typing = useDesktopDirectMessageTyping({
    conversationId: selectedId,
    disabled: state !== 'ready' || !selectedId || history.loadingMessages || peerDeleted,
  });
  function handleDraftChange(value: string) {
    composer.setDraft(value);
    typing.handleDraftChange(value);
  }
  function sendMessage(event: Parameters<typeof composer.sendMessage>[0]) {
    typing.stopTyping();
    return composer.sendMessage(event);
  }
  return {
    messages: history.messages,
    peerReadSequence: history.peerReadSequence,
    mutations,
    reactions,
    pins,
    search,
    refreshDirectMessageSearch: search.refreshActiveSearch,
    pendingMessages: outbox.items,
    attachments,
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
    refreshNewMessages: history.refreshNewMessages,
    draft: composer.draft,
    replyTarget: reply.replyTarget,
    replyUnavailable: reply.replyUnavailable,
    replyUnavailableMessage: reply.replyUnavailableMessage,
    chooseReply: reply.chooseReply,
    clearReply: reply.clearReply,
    typingUser: typing.typingUser,
    sending: composer.sending,
    setDraft: handleDraftChange,
    sendMessage,
    stopTyping: typing.stopTyping,
    threadFeedback,
    clearDraft: composer.clearDraft,
  };
}

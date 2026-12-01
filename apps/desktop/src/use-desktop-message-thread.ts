import type { DirectMessageSummary } from '../../../packages/contracts/direct-messages';
import type { SetStateAction } from 'react';
import type { DesktopMessageWorkspaceState } from './use-desktop-message-workspace';
import { useDesktopMessageHistory } from './use-desktop-message-history';
import { useDesktopMessageSend } from './use-desktop-message-send';

export function useDesktopMessageThread({
  state,
  selectedId,
  setConversations,
  threadFeedback,
  setThreadFeedback,
}: {
  state: DesktopMessageWorkspaceState;
  selectedId: string | null;
  setConversations(action: SetStateAction<DirectMessageSummary[]>): void;
  threadFeedback: string;
  setThreadFeedback(message: string): void;
}) {
  const history = useDesktopMessageHistory({ state, selectedId, setThreadFeedback });
  const composer = useDesktopMessageSend({
    selectedId,
    addSentMessage: history.addSentMessage,
    setConversations,
    setThreadFeedback,
  });
  return {
    messages: history.messages,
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

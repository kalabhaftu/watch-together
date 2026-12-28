import { useCallback, useState } from 'react';
import type { BlockedAccount } from './desktop-social-contracts';
import { useDesktopBlockActions } from './useDesktopBlockActions';
import { useDesktopMessageThread } from './use-desktop-message-thread';
import { useDesktopMessageWorkspace } from './use-desktop-message-workspace';
import { useDesktopDirectMessageEvents } from './useDesktopDirectMessageEvents';

/** Composes the direct-message workspace, selected thread, and block actions for the screen. */
export function useDesktopMessages(accountId: string) {
  const [threadFeedback, setThreadFeedback] = useState('');
  const workspace = useDesktopMessageWorkspace(setThreadFeedback);
  const thread = useDesktopMessageThread({
    state: workspace.state,
    accountId,
    selectedId: workspace.selectedId,
    peerDeleted: workspace.selectedConversation?.peer.isDeleted ?? false,
    setConversations: workspace.setConversations,
    markConversationRead: workspace.markConversationRead,
    threadFeedback,
    setThreadFeedback,
  });
  const { clearDraft, ...screenThread } = thread;

  const onMessagesChanged = useCallback((conversationId: string) => {
    void workspace.refreshConversations();
    if (workspace.selectedId?.toLowerCase() === conversationId.toLowerCase()) {
      thread.refreshNewMessages();
      void thread.refreshDirectMessageSearch();
      void thread.reactions.refresh();
      void thread.pins.refresh();
    }
  }, [thread.refreshDirectMessageSearch, thread.refreshNewMessages, thread.reactions.refresh, thread.pins.refresh, workspace.refreshConversations, workspace.selectedId]);
  const onEventsConnected = useCallback(() => {
    void workspace.refreshConversations();
    thread.refreshNewMessages();
    void thread.refreshDirectMessageSearch();
    void thread.reactions.refresh();
    void thread.pins.refresh();
  }, [thread.refreshDirectMessageSearch, thread.refreshNewMessages, thread.reactions.refresh, thread.pins.refresh, workspace.refreshConversations]);
  const onReadPositionChanged = useCallback((conversationId: string) => {
    if (workspace.selectedId?.toLowerCase() === conversationId.toLowerCase()) {
      thread.refreshNewMessages();
    }
  }, [thread.refreshNewMessages, workspace.selectedId]);
  useDesktopDirectMessageEvents({
    accountId,
    enabled: workspace.state === 'ready',
    onMessagesChanged,
    onReadPositionChanged,
    onConnected: onEventsConnected,
  });

  const onBlockCreated = useCallback((account: { id: string; username: string }, block: BlockedAccount) => {
    if (workspace.handleBlockCreated(account, block)) clearDraft();
  }, [clearDraft, workspace.handleBlockCreated]);
  const onRefreshWorkspace = useCallback(() => workspace.loadWorkspace(true), [workspace.loadWorkspace]);
  const blockActions = useDesktopBlockActions({
    onBlockCreated,
    onBlockRemoved: workspace.handleBlockRemoved,
    onRefreshWorkspace,
  });

  const screenWorkspace = {
    state: workspace.state,
    friends: workspace.friends,
    conversations: workspace.conversations,
    blocks: workspace.blocks,
    selectedId: workspace.selectedId,
    friendId: workspace.friendId,
    workspaceError: workspace.workspaceError,
    refreshing: workspace.refreshing,
    starting: workspace.starting,
    selectedConversation: workspace.selectedConversation,
    loadWorkspace: workspace.loadWorkspace,
    startConversation: workspace.startConversation,
    setFriendId: workspace.setFriendId,
    setSelectedId: workspace.setSelectedId,
  };

  return {
    ...screenWorkspace,
    ...screenThread,
    ...blockActions,
  };
}

import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { DirectMessageSummary } from '../../../packages/contracts/direct-messages';
import { listDesktopFriends } from './desktop-friends-client';
import type { DirectMessageFriend } from './desktop-direct-message-contracts';
import { readableDirectMessageError } from './desktop-direct-message-utils';
import type { BlockedAccount } from './desktop-social-contracts';

export type DesktopMessageWorkspaceState = 'loading' | 'ready' | 'unavailable';
const SIDEBAR_REFRESH_MS = 60_000;

export function useDesktopMessageWorkspace(setThreadFeedback: (message: string) => void) {
  const [state, setState] = useState<DesktopMessageWorkspaceState>('loading');
  const [friends, setFriends] = useState<DirectMessageFriend[]>([]);
  const [conversations, setConversations] = useState<DirectMessageSummary[]>([]);
  const [blocks, setBlocks] = useState<BlockedAccount[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [friendId, setFriendId] = useState('');
  const [workspaceError, setWorkspaceError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [starting, setStarting] = useState(false);
  const selectedIdRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const workspaceRequestRef = useRef(0);
  selectedIdRef.current = selectedId;

  const loadWorkspace = useCallback(async (silent = false): Promise<boolean> => {
    const requestId = ++workspaceRequestRef.current;
    if (!silent) setState('loading');
    setRefreshing(true);
    try {
      const [friendResult, conversationResult, blockResult] = await Promise.all([
        listDesktopFriends(),
        invoke<{ conversations: DirectMessageSummary[] }>('desktop_list_direct_conversations'),
        invoke<{ blocks: BlockedAccount[] }>('desktop_list_blocks'),
      ]);
      if (!mountedRef.current || requestId !== workspaceRequestRef.current) return true;
      if (!Array.isArray(conversationResult.conversations) || !Array.isArray(blockResult.blocks)) {
        throw new Error('The messages service returned an unexpected response.');
      }
      setFriends(friendResult.friends.map(({ id, username, displayName, statusText }) => ({ id, username, displayName, statusText })));
      setConversations(conversationResult.conversations);
      setBlocks(blockResult.blocks);
      if (selectedIdRef.current && !conversationResult.conversations.some((conversation) => conversation.id === selectedIdRef.current)) {
        setSelectedId(null);
        setThreadFeedback('');
      }
      setState('ready');
      setWorkspaceError('');
      return true;
    } catch (error) {
      if (mountedRef.current && requestId === workspaceRequestRef.current) {
        setWorkspaceError(readableDirectMessageError(error));
        if (!silent) setState('unavailable');
      }
      return requestId !== workspaceRequestRef.current;
    } finally {
      if (mountedRef.current && requestId === workspaceRequestRef.current) setRefreshing(false);
    }
  }, [setThreadFeedback]);

  const markConversationRead = useCallback((conversationId: string) => {
    workspaceRequestRef.current += 1;
    setConversations((current) => current.map((conversation) =>
      conversation.id.toLowerCase() === conversationId.toLowerCase() && conversation.unreadCount > 0
        ? { ...conversation, unreadCount: 0 }
        : conversation,
    ));
    void loadWorkspace(true);
  }, [loadWorkspace]);

  const handleBlockCreated = useCallback((account: { id: string; username: string }, block: BlockedAccount) => {
    setBlocks((current) => [block, ...current.filter((entry) => entry.userId !== account.id)]);
    setFriends((current) => current.filter((friend) => friend.id !== account.id));
    setConversations((current) => current.filter((conversation) => conversation.peer.id !== account.id));
    const selectedConversationBlocked = conversations.some((conversation) => conversation.id === selectedId && conversation.peer.id === account.id);
    if (selectedConversationBlocked) setSelectedId(null);
    if (friendId === account.id) setFriendId('');
    return selectedConversationBlocked;
  }, [conversations, friendId, selectedId]);

  const handleBlockRemoved = useCallback((userId: string) => {
    setBlocks((current) => current.filter((entry) => entry.userId !== userId));
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void loadWorkspace();
    return () => { mountedRef.current = false; };
  }, [loadWorkspace]);

  useEffect(() => {
    if (state !== 'ready') return;
    let inFlight = false;
    const refresh = async () => {
      if (inFlight || document.visibilityState !== 'visible') return;
      inFlight = true;
      await loadWorkspace(true);
      inFlight = false;
    };
    const onVisibility = () => { if (document.visibilityState === 'visible') void refresh(); };
    const timer = window.setInterval(() => void refresh(), SIDEBAR_REFRESH_MS);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [loadWorkspace, state]);

  async function startConversation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const peer = friends.find((friend) => friend.id === friendId);
    if (!peer || starting) return;
    setStarting(true);
    setThreadFeedback('');
    try {
      const result = await invoke<{ conversation: DirectMessageSummary }>('desktop_open_direct_conversation', { userId: peer.id });
      const opened = result.conversation;
      setConversations((current) => [opened, ...current.filter((entry) => entry.id !== opened.id)]);
      setSelectedId(opened.id);
      setFriendId('');
    } catch (error) {
      setThreadFeedback(readableDirectMessageError(error));
    } finally {
      setStarting(false);
    }
  }

  const selectedConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === selectedId) ?? null,
    [conversations, selectedId],
  );

  return {
    state,
    friends,
    conversations,
    blocks,
    selectedId,
    friendId,
    workspaceError,
    refreshing,
    starting,
    selectedConversation,
    loadWorkspace,
    markConversationRead,
    startConversation,
    setFriendId,
    setSelectedId,
    setConversations,
    handleBlockCreated,
    handleBlockRemoved,
  };
}

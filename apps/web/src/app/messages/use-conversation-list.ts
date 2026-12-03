import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DirectMessagesError,
  directMessagesRequest,
} from './messages-client';
import {
  isDirectMessageUserId,
  readConversationFromResponse,
  readConversationList,
  type DirectMessageSummary,
} from '../../../../../packages/contracts/direct-messages';

export type ConversationListState = 'loading' | 'ready' | 'signed-out' | 'unavailable';
const CONVERSATION_REFRESH_MS = 60_000;

export function useConversationList(initialUserId: string | null, setFeedback: (message: string) => void) {
  const [state, setState] = useState<ConversationListState>('loading');
  const [conversations, setConversations] = useState<DirectMessageSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [conversationBusy, setConversationBusy] = useState(false);
  const openedUserRef = useRef<string | null>(null);
  const conversationRequestRef = useRef(0);
  const conversationLoadRef = useRef<Promise<boolean> | null>(null);
  const conversationRefreshPendingRef = useRef(false);
  const conversationRefreshSilentRef = useRef(true);
  const loadConversationsRef = useRef<(silent?: boolean) => Promise<boolean>>(async () => false);

  const loadConversations = useCallback(async (silent = false): Promise<boolean> => {
    if (conversationLoadRef.current) {
      conversationRefreshPendingRef.current = true;
      conversationRefreshSilentRef.current = conversationRefreshSilentRef.current && silent;
      return conversationLoadRef.current;
    }
    const requestId = ++conversationRequestRef.current;
    const request = (async () => {
      try {
        const result = await directMessagesRequest('/api/direct-messages/conversations', 'GET');
        const list = readConversationList(result);
        if (!list) throw new DirectMessagesError('The messages service returned an unexpected response.', 502);
        if (requestId !== conversationRequestRef.current) return true;
        setConversations(list);
        setLoadError('');
        return true;
      } catch (error) {
        if (requestId !== conversationRequestRef.current) return true;
        if (!silent) setLoadError(error instanceof DirectMessagesError ? error.message : 'Could not load conversations. Try again.');
        if (error instanceof DirectMessagesError && error.status === 401) setState('signed-out');
        return false;
      }
    })();
    conversationLoadRef.current = request;
    let succeeded = false;
    try {
      succeeded = await request;
      return succeeded;
    } finally {
      if (conversationLoadRef.current === request) conversationLoadRef.current = null;
      if (conversationRefreshPendingRef.current) {
        conversationRefreshPendingRef.current = false;
        const pendingSilent = conversationRefreshSilentRef.current;
        conversationRefreshSilentRef.current = true;
        void loadConversationsRef.current(pendingSilent);
      }
    }
  }, []);
  loadConversationsRef.current = loadConversations;

  const markConversationRead = useCallback((conversationId: string) => {
    conversationRequestRef.current += 1;
    setConversations((current) => current.map((conversation) => conversation.id === conversationId
      ? { ...conversation, unreadCount: 0 }
      : conversation));
    void loadConversations(true);
  }, [loadConversations]);

  useEffect(() => {
    let active = true;
    async function initialize() {
      setState('loading');
      setLoadError('');
      try {
        const result = await directMessagesRequest('/api/direct-messages/conversations', 'GET');
        const list = readConversationList(result);
        if (!list) throw new DirectMessagesError('The messages service returned an unexpected response.', 502);
        if (!active) return;
        setConversations(list);
        setState('ready');

        if (initialUserId && isDirectMessageUserId(initialUserId) && openedUserRef.current !== initialUserId) {
          openedUserRef.current = initialUserId;
          setConversationBusy(true);
          try {
            const openedResult = await directMessagesRequest('/api/direct-messages/conversations', 'POST', { userId: initialUserId });
            const conversation = readConversationFromResponse(openedResult);
            if (!conversation) throw new DirectMessagesError('The messages service returned an unexpected response.', 502);
            if (!active) return;
            setConversations((current) => [conversation, ...current.filter((entry) => entry.id !== conversation.id)]);
            setSelectedId(conversation.id);
          } catch (error) {
            if (!active) return;
            if (error instanceof DirectMessagesError && error.status === 401) {
              setState('signed-out');
            } else {
              setFeedback(error instanceof DirectMessagesError ? error.message : 'Could not open that conversation. Try again.');
            }
          } finally {
            if (active) setConversationBusy(false);
          }
        }
      } catch (error) {
        if (!active) return;
        if (error instanceof DirectMessagesError && error.status === 401) {
          setState('signed-out');
        } else {
          setState('unavailable');
          setLoadError(error instanceof DirectMessagesError ? error.message : 'Could not load conversations. Try again.');
        }
      }
    }
    void initialize();
    return () => { active = false; };
  }, [initialUserId, setFeedback]);

  useEffect(() => {
    if (state !== 'ready') return;
    const refresh = async () => {
      if (document.visibilityState !== 'visible') return;
      await loadConversations(true);
    };
    const onVisibility = () => { if (document.visibilityState === 'visible') void refresh(); };
    const timer = window.setInterval(() => void refresh(), CONVERSATION_REFRESH_MS);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [loadConversations, state]);

  const selectedConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === selectedId) ?? null,
    [conversations, selectedId],
  );

  return {
    state,
    setState,
    conversations,
    setConversations,
    selectedId,
    setSelectedId,
    selectedConversation,
    loadError,
    conversationBusy,
    loadConversations,
    markConversationRead,
  };
}

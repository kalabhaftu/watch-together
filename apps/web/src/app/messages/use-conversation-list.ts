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

  const loadConversations = useCallback(async (silent = false): Promise<boolean> => {
    const requestId = ++conversationRequestRef.current;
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
  }, []);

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
    let inFlight = false;
    const refresh = async () => {
      if (inFlight || document.visibilityState !== 'visible') return;
      inFlight = true;
      try { await loadConversations(true); }
      finally { inFlight = false; }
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

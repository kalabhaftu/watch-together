'use client';

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { DirectMessagesError, directMessagesRequest } from './messages-client';
import {
  readMessagePage,
  type DirectMessage,
} from '../../../../../packages/contracts/direct-messages';
import type { ConversationListState } from './use-conversation-list';

const INITIAL_PAGE_SIZE = 30;
const DELTA_PAGE_SIZE = 50;
const DELTA_REFRESH_MS = 20_000;

function mergeBySequence(current: DirectMessage[], incoming: DirectMessage[]) {
  const known = new Set(current.map((message) => message.id));
  return [...current, ...incoming.filter((message) => !known.has(message.id))]
    .sort((left, right) => left.sequence - right.sequence);
}

export function useDirectMessageHistory({
  state,
  selectedId,
  setSelectedId,
  setState,
  setFeedback,
  onHistoryRead,
}: {
  state: ConversationListState;
  selectedId: string | null;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setState: Dispatch<SetStateAction<ConversationListState>>;
  setFeedback: Dispatch<SetStateAction<string>>;
  onHistoryRead(conversationId: string): void;
}) {
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [peerReadSequence, setPeerReadSequence] = useState<number | null>(null);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const latestCursorRef = useRef<string | null>(null);
  const refreshDeltaRef = useRef<(() => void) | null>(null);
  const messagesRef = useRef<DirectMessage[]>([]);
  const historyRef = useRef<HTMLOListElement | null>(null);
  const selectedIdRef = useRef<string | null>(selectedId);
  selectedIdRef.current = selectedId;

  const addMessage = useCallback((message: DirectMessage) => {
    if (selectedIdRef.current !== message.conversationId) return;
    const history = historyRef.current;
    const keepAtBottom = history !== null && history.scrollHeight - history.scrollTop - history.clientHeight < 48;
    const merged = mergeBySequence(messagesRef.current, [message]);
    messagesRef.current = merged;
    setMessages(merged);
    if (keepAtBottom) requestAnimationFrame(() => {
      if (historyRef.current) historyRef.current.scrollTop = historyRef.current.scrollHeight;
    });
  }, []);

  const replaceMessage = useCallback((message: DirectMessage) => {
    if (selectedIdRef.current !== message.conversationId) return;
    let found = false;
    const updated = messagesRef.current.map((current) => {
      if (current.id !== message.id) return current;
      found = true;
      return message;
    });
    if (!found) return;
    messagesRef.current = updated;
    setMessages(updated);
  }, []);

  const clearMessages = useCallback(() => {
    messagesRef.current = [];
    latestCursorRef.current = null;
    setMessages([]);
    setPeerReadSequence(null);
  }, []);

  useEffect(() => {
    if (state !== 'ready' || !selectedId) {
      clearMessages();
      setOlderCursor(null);
      setLoadingMessages(false);
      setHistoryError('');
      return;
    }

    let active = true;
    let inFlight = false;
    let pendingRefresh = false;
    const conversationId = selectedId;
    clearMessages();
    setOlderCursor(null);
    setLoadingMessages(true);
    setHistoryError('');
    setFeedback('');

    const loadInitial = async (): Promise<boolean> => {
      try {
        const result = await directMessagesRequest(
          `/api/direct-messages/conversations/${encodeURIComponent(conversationId)}/messages?limit=${INITIAL_PAGE_SIZE}`,
          'GET',
        );
        const page = readMessagePage(result, conversationId);
        if (!page) throw new DirectMessagesError('The messages service returned an unexpected response.', 502);
        if (!active) return false;
        const ordered = [...page.messages].sort((left, right) => left.sequence - right.sequence);
        messagesRef.current = ordered;
        setMessages(ordered);
        setPeerReadSequence(page.peerReadSequence);
        setOlderCursor(page.nextCursor);
        latestCursorRef.current = page.latestCursor;
        onHistoryRead(conversationId);
        requestAnimationFrame(() => {
          if (active && historyRef.current) historyRef.current.scrollTop = historyRef.current.scrollHeight;
        });
        return true;
      } catch (error) {
        if (!active) return false;
        if (error instanceof DirectMessagesError && error.status === 401) setState('signed-out');
        setHistoryError(error instanceof DirectMessagesError ? error.message : 'Could not load this conversation. Try again.');
        return false;
      } finally {
        if (active) setLoadingMessages(false);
      }
    };

    const refreshDelta = async () => {
      if (!active || inFlight || document.visibilityState !== 'visible' || latestCursorRef.current === null) return;
      inFlight = true;
      try {
        let cursor: string | null = latestCursorRef.current;
        for (let pageNumber = 0; pageNumber < 3 && cursor; pageNumber += 1) {
          const query = new URLSearchParams({ limit: String(DELTA_PAGE_SIZE), after: cursor });
          const result = await directMessagesRequest(
            `/api/direct-messages/conversations/${encodeURIComponent(conversationId)}/messages?${query.toString()}`,
            'GET',
          );
          const page = readMessagePage(result, conversationId);
          if (!page) throw new DirectMessagesError('The messages service returned an unexpected response.', 502);
          if (!active) return;
          const history = historyRef.current;
          const keepAtBottom = history !== null && history.scrollHeight - history.scrollTop - history.clientHeight < 48;
          const merged = mergeBySequence(messagesRef.current, page.messages);
          messagesRef.current = merged;
          setMessages(merged);
          setPeerReadSequence(page.peerReadSequence);
          if (keepAtBottom) requestAnimationFrame(() => {
            if (active && historyRef.current) historyRef.current.scrollTop = historyRef.current.scrollHeight;
          });
          cursor = page.nextCursor;
          latestCursorRef.current = cursor ?? page.latestCursor;
        }
      } catch (error) {
        if (!active) return;
        if (error instanceof DirectMessagesError && error.status === 401) setState('signed-out');
        else if (error instanceof DirectMessagesError && error.status === 404) {
          setFeedback('This conversation is no longer available.');
          setSelectedId(null);
        } else {
          setFeedback(error instanceof DirectMessagesError ? error.message : 'New messages could not be checked.');
        }
      } finally {
        inFlight = false;
        if (active && pendingRefresh) {
          pendingRefresh = false;
          queueMicrotask(() => { void refreshDelta(); });
        }
      }
    };

    const requestRefresh = () => {
      if (inFlight) { pendingRefresh = true; return; }
      void refreshDelta();
    };
    refreshDeltaRef.current = requestRefresh;

    let timer: number | null = null;
    const onVisibility = () => { if (document.visibilityState === 'visible') requestRefresh(); };
    void loadInitial().then((loaded) => {
      if (!active || !loaded) return;
      timer = window.setInterval(requestRefresh, DELTA_REFRESH_MS);
      document.addEventListener('visibilitychange', onVisibility);
    });

    return () => {
      active = false;
      if (refreshDeltaRef.current === requestRefresh) refreshDeltaRef.current = null;
      if (timer !== null) window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      if (selectedIdRef.current === conversationId) {
        messagesRef.current = [];
        latestCursorRef.current = null;
      }
    };
  }, [clearMessages, selectedId, state, historyAttempt, setFeedback, setSelectedId, setState, onHistoryRead]);

  const loadOlder = useCallback(async () => {
    const conversationId = selectedId;
    if (!conversationId || !olderCursor || loadingOlder) return;
    setLoadingOlder(true);
    setFeedback('');
    try {
      const history = historyRef.current;
      const previousHeight = history?.scrollHeight ?? 0;
      const previousTop = history?.scrollTop ?? 0;
      const query = new URLSearchParams({ limit: String(INITIAL_PAGE_SIZE), cursor: olderCursor });
      const result = await directMessagesRequest(
        `/api/direct-messages/conversations/${encodeURIComponent(conversationId)}/messages?${query.toString()}`,
        'GET',
      );
      const page = readMessagePage(result, conversationId);
      if (!page) throw new DirectMessagesError('The messages service returned an unexpected response.', 502);
      if (selectedIdRef.current !== conversationId) return;
      const merged = mergeBySequence(messagesRef.current, page.messages);
      messagesRef.current = merged;
      setMessages(merged);
      setPeerReadSequence(page.peerReadSequence);
      setOlderCursor(page.nextCursor);
      requestAnimationFrame(() => {
        if (!historyRef.current) return;
        historyRef.current.scrollTop = previousTop + historyRef.current.scrollHeight - previousHeight;
      });
    } catch (error) {
      if (error instanceof DirectMessagesError && error.status === 401) setState('signed-out');
      setFeedback(error instanceof DirectMessagesError ? error.message : 'Older messages could not be loaded.');
    } finally {
      setLoadingOlder(false);
    }
  }, [loadingOlder, olderCursor, selectedId, setFeedback, setState]);

  const refreshLatest = useCallback(() => refreshDeltaRef.current?.(), []);

  return {
    messages,
    peerReadSequence,
    olderCursor,
    loadingMessages,
    loadingOlder,
    historyError,
    historyRef,
    addMessage,
    replaceMessage,
    clearMessages,
    loadOlder,
    refreshLatest,
    retryHistory: () => setHistoryAttempt((attempt) => attempt + 1),
  };
}

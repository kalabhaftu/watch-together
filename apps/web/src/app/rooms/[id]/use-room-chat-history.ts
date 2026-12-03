'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { roomRequest, RoomRequestError } from '../../room-request';
import { readPage, type ChatMessage } from './room-chat-contracts';

const PAGE_SIZE = 30;

function compareMessages(a: ChatMessage, b: ChatMessage) {
  return a.sequence - b.sequence;
}

function reconcileMessages(
  current: readonly ChatMessage[],
  requestedIds: readonly string[],
  incoming: readonly ChatMessage[],
): ChatMessage[] {
  const requested = new Set(requestedIds);
  const updates = new Map(incoming.map((message) => [message.id, message]));
  return current
    .flatMap((message) => {
      if (!requested.has(message.id)) return [message];
      const replacement = updates.get(message.id);
      return replacement ? [replacement] : [];
    })
    .sort(compareMessages);
}

export function useRoomChatHistory(roomId: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [message, setMessage] = useState('');
  const [signedOut, setSignedOut] = useState(false);
  const [accessRevoked, setAccessRevoked] = useState(false);
  const [connected, setConnected] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const atBottomRef = useRef(true);
  const initialPageRef = useRef(true);
  const latestCursorRef = useRef<string | null>(null);
  const signedOutRef = useRef(false);
  const accessRevokedRef = useRef(false);
  const activeRef = useRef(true);
  const inFlightRef = useRef(false);
  const pendingRefreshRef = useRef(false);

  useEffect(() => {
    activeRef.current = true;
    return () => { activeRef.current = false; };
  }, []);

  const mergeMessages = useCallback((incoming: ChatMessage[], source: 'initial' | 'poll' | 'older' | 'send') => {
    const current = messagesRef.current;
    const known = new Set(current.map((item) => item.id));
    const added = incoming.filter((item) => !known.has(item.id));
    const merged = [...current, ...added].sort(compareMessages);
    messagesRef.current = merged;
    setMessages(merged);
    if (source === 'initial') {
      atBottomRef.current = true;
    } else if (source === 'poll' && !atBottomRef.current && added.length > 0) {
      setUnreadCount((count) => count + added.length);
    } else if (source === 'send') {
      atBottomRef.current = true;
      setUnreadCount(0);
    }
  }, []);

  const handleRequestError = useCallback((error: unknown, fallback: string) => {
    if (error instanceof RoomRequestError && error.status === 401) {
      signedOutRef.current = true;
      setSignedOut(true);
      setConnected(false);
      setMessage('Your sign-in expired.');
    } else if (error instanceof RoomRequestError && error.status === 404) {
      accessRevokedRef.current = true;
      setAccessRevoked(true);
      setConnected(false);
      setMessage('Your access to this room has ended.');
    } else {
      setMessage(error instanceof RoomRequestError ? error.message : fallback);
    }
  }, []);

  const markAccessRevoked = useCallback(() => {
    accessRevokedRef.current = true;
    setAccessRevoked(true);
    setConnected(false);
    setMessage('Your access to this room has ended.');
  }, []);

  const refresh = useCallback(async (initial = false) => {
    if (signedOutRef.current || accessRevokedRef.current) return;
    if (inFlightRef.current) {
      pendingRefreshRef.current = true;
      return;
    }
    inFlightRef.current = true;
    try {
      if (initialPageRef.current) {
        const result = await roomRequest(
          '/api/rooms/' + encodeURIComponent(roomId) + '/messages?limit=' + PAGE_SIZE,
          'GET',
        );
        const page = readPage(result, roomId);
        if (!page) throw new RoomRequestError('The chat service returned an unexpected response.', 502);
        if (!activeRef.current) return;
        mergeMessages([...page.messages].reverse(), 'initial');
        setOlderCursor(page.nextCursor);
        latestCursorRef.current = page.latestCursor;
        initialPageRef.current = false;
      } else {
        let cursor = latestCursorRef.current;
        let pageCount = 0;
        do {
          const query = cursor
            ? 'limit=50&after=' + encodeURIComponent(cursor)
            : 'limit=1';
          const result = await roomRequest(
            '/api/rooms/' + encodeURIComponent(roomId) + '/messages?' + query,
            'GET',
          );
          const page = readPage(result, roomId);
          if (!page) throw new RoomRequestError('The chat service returned an unexpected response.', 502);
          if (!activeRef.current) return;
          mergeMessages(cursor ? page.messages : [...page.messages].reverse(), 'poll');
          cursor = cursor && page.nextCursor ? page.nextCursor : null;
          latestCursorRef.current = cursor ?? page.latestCursor;
          pageCount += 1;
        } while (cursor && pageCount < 3);
      }
      setConnected(true);
      signedOutRef.current = false;
      setSignedOut(false);
      setMessage('');
    } catch (error) {
      if (!activeRef.current) return;
      setConnected(false);
      handleRequestError(error, 'Chat could not be reached.');
    } finally {
      inFlightRef.current = false;
      if (activeRef.current && initial) setLoading(false);
      if (activeRef.current && pendingRefreshRef.current && !signedOutRef.current && !accessRevokedRef.current) {
        pendingRefreshRef.current = false;
        queueMicrotask(() => { void refresh(); });
      } else {
        pendingRefreshRef.current = false;
      }
    }
  }, [handleRequestError, mergeMessages, roomId]);

  const loadOlder = useCallback(async () => {
    if (!olderCursor || loadingOlder) return;
    setLoadingOlder(true);
    setMessage('');
    try {
      const result = await roomRequest(
        '/api/rooms/' + encodeURIComponent(roomId) + '/messages?limit=' + PAGE_SIZE + '&cursor=' + encodeURIComponent(olderCursor),
        'GET',
      );
      const page = readPage(result, roomId);
      if (!page) throw new RoomRequestError('The chat service returned an unexpected response.', 502);
      const before = scrollRef.current?.scrollHeight ?? 0;
      atBottomRef.current = false;
      mergeMessages([...page.messages].reverse(), 'older');
      setOlderCursor(page.nextCursor);
      requestAnimationFrame(() => {
        const element = scrollRef.current;
        if (element) {
          element.scrollTop += element.scrollHeight - before;
          atBottomRef.current = false;
        }
      });
    } catch (error) {
      handleRequestError(error, 'Older messages could not be loaded.');
    } finally {
      setLoadingOlder(false);
    }
  }, [handleRequestError, loadingOlder, mergeMessages, olderCursor, roomId]);

  const onScroll = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;
    atBottomRef.current = element.scrollHeight - element.clientHeight - element.scrollTop < 48;
    if (atBottomRef.current) setUnreadCount(0);
  }, []);

  const jumpToLatest = useCallback(() => {
    atBottomRef.current = true;
    setUnreadCount(0);
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, []);

  const addSentMessage = useCallback((created: ChatMessage) => {
    mergeMessages([created], 'send');
    setConnected(true);
  }, [mergeMessages]);

  const replaceMessage = useCallback((updated: ChatMessage) => {
    const current = messagesRef.current;
    if (!current.some((message) => message.id === updated.id)) return;
    const next = current.map((message) => message.id === updated.id ? updated : message).sort(compareMessages);
    messagesRef.current = next;
    setMessages(next);
  }, []);

  const removeMessage = useCallback((messageId: string) => {
    const next = messagesRef.current.filter((message) => message.id !== messageId);
    messagesRef.current = next;
    setMessages(next);
  }, []);

  const refreshKnownMessages = useCallback(async () => {
    if (signedOutRef.current || accessRevokedRef.current) return;
    const ids = messagesRef.current.map((message) => message.id);
    for (let offset = 0; offset < ids.length; offset += 50) {
      const requested = ids.slice(offset, offset + 50);
      try {
        const result = await roomRequest(
          `/api/rooms/${encodeURIComponent(roomId)}/messages?ids=${requested.join(',')}`,
          'GET',
        );
        const page = readPage(result, roomId);
        if (!page) throw new RoomRequestError('The chat service returned an unexpected response.', 502);
        if (!activeRef.current) return;
        const next = reconcileMessages(messagesRef.current, requested, page.messages);
        messagesRef.current = next;
        setMessages(next);
      } catch (error) {
        if (activeRef.current) handleRequestError(error, 'Loaded messages could not be refreshed.');
        return;
      }
    }
  }, [handleRequestError, roomId]);

  useEffect(() => {
    if (!atBottomRef.current) return;
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages]);

  return {
    messages,
    olderCursor,
    loading,
    loadingOlder,
    unreadCount,
    message,
    setMessage,
    signedOut,
    accessRevoked,
    connected,
    scrollRef,
    refresh,
    loadOlder,
    onScroll,
    jumpToLatest,
    handleRequestError,
    markAccessRevoked,
    addSentMessage,
    replaceMessage,
    refreshKnownMessages,
  };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';

export type RoomMessage = {
  id: string;
  roomId: string;
  sequence: number;
  sender: { userId: string; username: string; displayName: string };
  content: string;
  createdAt: string;
};

type MessagePage = {
  messages: RoomMessage[];
  nextCursor: string | null;
  latestCursor: string;
};

export type SyncState = 'loading' | 'ready' | 'catching-up' | 'reconnecting' | 'unavailable';

const REFRESH_INTERVAL_MS = 15_000;
const MAX_DELTA_PAGES_PER_REFRESH = 8;
const MAX_MESSAGES_PER_PAGE = 50;

function mergeMessages(current: RoomMessage[], incoming: RoomMessage[]): RoomMessage[] {
  if (incoming.length === 0) return current;
  const bySequence = new Map(current.map((message) => [message.sequence, message]));
  let changed = false;
  for (const message of incoming) {
    if (bySequence.get(message.sequence)?.id !== message.id) changed = true;
    bySequence.set(message.sequence, message);
  }
  if (!changed) return current;
  return [...bySequence.values()].sort((left, right) => left.sequence - right.sequence);
}

function chatErrorMessage(cause: unknown): string {
  if (typeof cause === 'string') return cause;
  if (cause instanceof Error && cause.message) return cause.message;
  if (typeof cause === 'object' && cause !== null && 'message' in cause && typeof cause.message === 'string') {
    return cause.message;
  }
  return 'The chat service could not complete the request.';
}

function nearBottom(element: HTMLDivElement): boolean {
  return element.scrollHeight - element.scrollTop - element.clientHeight < 72;
}

/** Owns room-message history reads, cursor recovery, pagination, and scroll reconciliation. */
export function useDesktopRoomChatHistory({
  roomId,
  setError,
}: {
  roomId: string;
  setError(message: string): void;
}) {
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [syncState, setSyncState] = useState<SyncState>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [canLoadEarlier, setCanLoadEarlier] = useState(false);
  const [newMessages, setNewMessages] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<RoomMessage[]>([]);
  const latestCursorRef = useRef<string | null>(null);
  const olderCursorRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);
  const refreshRequestedRef = useRef(false);
  const refreshRef = useRef<(() => void) | null>(null);
  const generationRef = useRef(0);
  const currentRoomIdRef = useRef(roomId);
  currentRoomIdRef.current = roomId;

  const applyMessages = useCallback((incoming: RoomMessage[], autoScroll: boolean) => {
    const generation = generationRef.current;
    const element = messageListRef.current;
    const shouldScroll = autoScroll && (!element || nearBottom(element));
    const merged = mergeMessages(messagesRef.current, incoming);
    if (merged === messagesRef.current) return;
    messagesRef.current = merged;
    setMessages(merged);
    if (incoming.length > 0 && shouldScroll) {
      setNewMessages(false);
      requestAnimationFrame(() => {
        const current = messageListRef.current;
        if (current && generationRef.current === generation) current.scrollTop = current.scrollHeight;
      });
    } else if (incoming.length > 0 && autoScroll) {
      setNewMessages(true);
    }
  }, []);

  const recordSentMessage = useCallback((message: RoomMessage) => {
    if (message.roomId.toLowerCase() !== currentRoomIdRef.current.toLowerCase()) return;
    applyMessages([message], true);
    setSyncState('ready');
    setError('');
    setLastUpdated(new Date().toISOString());
  }, [applyMessages, setError]);

  const markAccessRevoked = useCallback(() => {
    setSyncState('unavailable');
    setError('Room chat access ended. Reopen the room to reconnect.');
  }, [setError]);

  useEffect(() => {
    const generation = ++generationRef.current;
    let disposed = false;
    const isCurrent = () =>
      !disposed && generationRef.current === generation && currentRoomIdRef.current === roomId;
    messagesRef.current = [];
    latestCursorRef.current = null;
    olderCursorRef.current = null;
    inFlightRef.current = false;
    refreshRequestedRef.current = false;
    setMessages([]);
    setSyncState('loading');
    setRefreshing(false);
    setLoadingEarlier(false);
    setError('');
    setCanLoadEarlier(false);
    setNewMessages(false);
    setLastUpdated(null);

    const runQueuedRefresh = () => {
      if (!isCurrent() || !refreshRequestedRef.current) return;
      refreshRequestedRef.current = false;
      refreshRef.current?.();
    };

    const loadInitial = async () => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setRefreshing(true);
      setSyncState('loading');
      try {
        const page = await invoke<MessagePage>('desktop_room_messages', { roomId, cursor: null, after: null });
        if (!isCurrent()) return;
        if (!Array.isArray(page.messages) || page.messages.length > MAX_MESSAGES_PER_PAGE || !page.latestCursor) {
          throw new Error('The chat service returned an invalid message page.');
        }
        messagesRef.current = mergeMessages([], page.messages);
        setMessages(messagesRef.current);
        latestCursorRef.current = page.latestCursor;
        olderCursorRef.current = page.nextCursor;
        setCanLoadEarlier(page.nextCursor !== null);
        setSyncState('ready');
        setError('');
        setLastUpdated(new Date().toISOString());
        requestAnimationFrame(() => {
          const current = messageListRef.current;
          if (current && isCurrent()) current.scrollTop = current.scrollHeight;
        });
      } catch (cause) {
        if (isCurrent()) {
          setSyncState('unavailable');
          setError(chatErrorMessage(cause));
        }
      } finally {
        if (generationRef.current === generation) {
          inFlightRef.current = false;
          if (isCurrent()) {
            setRefreshing(false);
            runQueuedRefresh();
          }
        }
      }
    };

    const refresh = async () => {
      if (!isCurrent() || document.visibilityState !== 'visible') return;
      if (inFlightRef.current) {
        refreshRequestedRef.current = true;
        return;
      }
      if (!latestCursorRef.current) {
        await loadInitial();
        return;
      }

      inFlightRef.current = true;
      setRefreshing(true);
      try {
        let after = latestCursorRef.current;
        let nextAfter = after;
        let added: RoomMessage[] = [];
        let hasMorePages = false;
        for (let pageNumber = 0; pageNumber < MAX_DELTA_PAGES_PER_REFRESH; pageNumber += 1) {
          const page = await invoke<MessagePage>('desktop_room_messages', { roomId, cursor: null, after });
          if (!isCurrent()) return;
          if (!Array.isArray(page.messages) || page.messages.length > MAX_MESSAGES_PER_PAGE || !page.latestCursor) {
            throw new Error('The chat service returned an invalid message page.');
          }
          added = added.concat(page.messages);
          if (page.nextCursor !== null) {
            after = page.nextCursor;
            nextAfter = after;
            hasMorePages = true;
          } else {
            nextAfter = page.latestCursor;
            hasMorePages = false;
            break;
          }
        }
        latestCursorRef.current = nextAfter;
        applyMessages(added, true);
        setSyncState(hasMorePages ? 'catching-up' : 'ready');
        setError('');
        setLastUpdated(new Date().toISOString());
      } catch (cause) {
        if (isCurrent()) {
          setSyncState('reconnecting');
          setError(chatErrorMessage(cause));
        }
      } finally {
        if (generationRef.current === generation) {
          inFlightRef.current = false;
          if (isCurrent()) {
            setRefreshing(false);
            runQueuedRefresh();
          }
        }
      }
    };

    refreshRef.current = () => { void refresh(); };
    void loadInitial();
    const timer = window.setInterval(() => void refresh(), REFRESH_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      disposed = true;
      if (generationRef.current === generation) {
        generationRef.current += 1;
        inFlightRef.current = false;
      }
      refreshRequestedRef.current = false;
      refreshRef.current = null;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [applyMessages, roomId, setError]);

  async function loadEarlier() {
    const cursor = olderCursorRef.current;
    const generation = generationRef.current;
    const requestRoomId = roomId;
    const isCurrent = () => generationRef.current === generation && currentRoomIdRef.current === requestRoomId;
    if (!cursor || inFlightRef.current || loadingEarlier) return;
    inFlightRef.current = true;
    setLoadingEarlier(true);
    setRefreshing(true);
    setError('');
    const element = messageListRef.current;
    const oldHeight = element?.scrollHeight ?? 0;
    try {
      const page = await invoke<MessagePage>('desktop_room_messages', { roomId: requestRoomId, cursor, after: null });
      if (!isCurrent()) return;
      if (!Array.isArray(page.messages) || page.messages.length > MAX_MESSAGES_PER_PAGE || !page.latestCursor) {
        throw new Error('The chat service returned an invalid message page.');
      }
      applyMessages(page.messages, false);
      olderCursorRef.current = page.nextCursor;
      setCanLoadEarlier(page.nextCursor !== null);
      requestAnimationFrame(() => {
        const current = messageListRef.current;
        if (current && isCurrent()) current.scrollTop += current.scrollHeight - oldHeight;
      });
    } catch (cause) {
      if (isCurrent()) setError(chatErrorMessage(cause));
    } finally {
      if (isCurrent()) {
        inFlightRef.current = false;
        setLoadingEarlier(false);
        setRefreshing(false);
        if (refreshRequestedRef.current) {
          refreshRequestedRef.current = false;
          refreshRef.current?.();
        }
      }
    }
  }

  function refreshNow() {
    refreshRef.current?.();
  }

  function jumpToLatest() {
    const list = messageListRef.current;
    if (list) list.scrollTop = list.scrollHeight;
    setNewMessages(false);
  }

  return {
    messages,
    syncState,
    refreshing,
    loadingEarlier,
    canLoadEarlier,
    newMessages,
    lastUpdated,
    messageListRef,
    hasInFlightRequest: inFlightRef.current,
    refreshNow,
    loadEarlier,
    jumpToLatest,
    recordSentMessage,
    markAccessRevoked,
  };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomMessage } from '../../../packages/contracts/room-messages';
import { readDesktopRoomMessagePage, refreshDesktopRoomMessageChanges } from './desktop-room-message-client';
import { readableRoomMessageError } from './desktop-room-message-utils';

export type { RoomMessage };

export type SyncState = 'loading' | 'ready' | 'catching-up' | 'reconnecting' | 'unavailable';

const REFRESH_INTERVAL_MS = 15_000;
const MAX_DELTA_PAGES_PER_REFRESH = 8;

function mergeMessages(current: RoomMessage[], incoming: RoomMessage[]): RoomMessage[] {
  if (incoming.length === 0) return current;
  const bySequence = new Map(current.map((message) => [message.sequence, message]));
  let changed = false;
  for (const message of incoming) {
    const existing = bySequence.get(message.sequence);
    if (!existing || existing.id !== message.id || existing.content !== message.content ||
      existing.editedAt !== message.editedAt || existing.deletedAt !== message.deletedAt ||
      existing.sender.userId !== message.sender.userId || existing.sender.username !== message.sender.username ||
      existing.sender.displayName !== message.sender.displayName) changed = true;
    bySequence.set(message.sequence, message);
  }
  if (!changed) return current;
  return [...bySequence.values()].sort((left, right) => left.sequence - right.sequence);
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
  const refreshRef = useRef<((allowBackground?: boolean) => void) | null>(null);
  const backgroundRefreshRequestedRef = useRef(false);
  const knownRefreshPromiseRef = useRef<Promise<void> | null>(null);
  const knownRefreshRequestedRef = useRef(false);
  const knownRefreshRef = useRef<(() => void) | null>(null);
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

  const refreshKnownMessages = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;
    if (knownRefreshPromiseRef.current) {
      knownRefreshRequestedRef.current = true;
      return knownRefreshPromiseRef.current;
    }
    const requestRoomId = roomId;
    const generation = generationRef.current;
    const requestedIds = [...new Set(messagesRef.current.map((message) => message.id.toLowerCase()))];
    if (requestedIds.length === 0) return;

    const request = (async () => {
      try {
        const changed = await refreshDesktopRoomMessageChanges(requestRoomId, requestedIds);
        if (generationRef.current !== generation || currentRoomIdRef.current.toLowerCase() !== requestRoomId.toLowerCase()) return;
        const requested = new Set(requestedIds);
        const returned = new Set(changed.map((message) => message.id.toLowerCase()));
        const retained = messagesRef.current.filter((message) => {
          const id = message.id.toLowerCase();
          return !requested.has(id) || returned.has(id);
        });
        const reconciled = mergeMessages(retained, changed);
        if (reconciled !== messagesRef.current) {
          messagesRef.current = reconciled;
          setMessages(reconciled);
        }
        setLastUpdated(new Date().toISOString());
        setError('');
      } catch (cause) {
        if (generationRef.current === generation && currentRoomIdRef.current.toLowerCase() === requestRoomId.toLowerCase()) {
          setError(readableRoomMessageError(cause));
        }
      }
    })();
    knownRefreshPromiseRef.current = request;
    try {
      await request;
    } finally {
      if (knownRefreshPromiseRef.current === request) {
        knownRefreshPromiseRef.current = null;
        if (knownRefreshRequestedRef.current) {
          knownRefreshRequestedRef.current = false;
          queueMicrotask(() => knownRefreshRef.current?.());
        }
      }
    }
  }, [roomId, setError]);
  knownRefreshRef.current = () => { void refreshKnownMessages(); };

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
    backgroundRefreshRequestedRef.current = false;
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
      const allowBackground = backgroundRefreshRequestedRef.current;
      backgroundRefreshRequestedRef.current = false;
      refreshRef.current?.(allowBackground);
    };

    const loadInitial = async () => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setRefreshing(true);
      setSyncState('loading');
      try {
        const page = await readDesktopRoomMessagePage(roomId, { cursor: null, after: null });
        if (!isCurrent()) return;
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
          setError(readableRoomMessageError(cause));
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

    const refresh = async (allowBackground = false) => {
      if (!isCurrent() || (!allowBackground && document.visibilityState !== 'visible')) return;
      if (inFlightRef.current) {
        refreshRequestedRef.current = true;
        backgroundRefreshRequestedRef.current ||= allowBackground;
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
          const page = await readDesktopRoomMessagePage(roomId, { cursor: null, after });
          if (!isCurrent()) return;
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
        if (hasMorePages) {
          refreshRequestedRef.current = true;
          backgroundRefreshRequestedRef.current ||= allowBackground;
        }
        setSyncState(hasMorePages ? 'catching-up' : 'ready');
        setError('');
        setLastUpdated(new Date().toISOString());
      } catch (cause) {
        if (isCurrent()) {
          setSyncState('reconnecting');
          setError(readableRoomMessageError(cause));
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

    refreshRef.current = (allowBackground = false) => { void refresh(allowBackground); };
    void loadInitial();
    const timer = window.setInterval(() => void refresh(), REFRESH_INTERVAL_MS);
    const knownTimer = window.setInterval(() => void refreshKnownMessages(), 60_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
        void refreshKnownMessages();
      }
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
      knownRefreshRequestedRef.current = false;
      knownRefreshRef.current = null;
      window.clearInterval(timer);
      window.clearInterval(knownTimer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [applyMessages, refreshKnownMessages, roomId, setError]);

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
      const page = await readDesktopRoomMessagePage(requestRoomId, { cursor, after: null });
      if (!isCurrent()) return;
      applyMessages(page.messages, false);
      olderCursorRef.current = page.nextCursor;
      setCanLoadEarlier(page.nextCursor !== null);
      requestAnimationFrame(() => {
        const current = messageListRef.current;
        if (current && isCurrent()) current.scrollTop += current.scrollHeight - oldHeight;
      });
    } catch (cause) {
      if (isCurrent()) setError(readableRoomMessageError(cause));
    } finally {
      if (isCurrent()) {
        inFlightRef.current = false;
        setLoadingEarlier(false);
        setRefreshing(false);
        if (refreshRequestedRef.current) {
          refreshRequestedRef.current = false;
          const allowBackground = backgroundRefreshRequestedRef.current;
          backgroundRefreshRequestedRef.current = false;
          refreshRef.current?.(allowBackground);
        }
      }
    }
  }

  function refreshNow(allowBackground = false) {
    refreshRef.current?.(allowBackground);
  }

  function jumpToLatest() {
    const list = messageListRef.current;
    if (list) list.scrollTop = list.scrollHeight;
    setNewMessages(false);
  }

  const replaceMessage = useCallback((message: RoomMessage) => {
    if (currentRoomIdRef.current.toLowerCase() !== message.roomId.toLowerCase()) return;
    applyMessages([message], false);
  }, [applyMessages]);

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
    replaceMessage,
    refreshKnownMessages,
  };
}

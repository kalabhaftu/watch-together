import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DirectMessage, DirectMessagePage } from '../../../packages/contracts/direct-messages';
import { mergeDirectMessages, readableDirectMessageError } from './desktop-direct-message-utils';
import { refreshDesktopDirectMessageChanges } from './desktop-direct-messages-client';
import type { DesktopMessageWorkspaceState } from './use-desktop-message-workspace';

const INITIAL_PAGE_SIZE = 30;
const DELTA_PAGE_SIZE = 50;
const MAX_DELTA_PAGES_PER_REFRESH = 3;
const MESSAGE_REFRESH_MS = 20_000;

export function useDesktopMessageHistory({
  state,
  selectedId,
  setThreadFeedback,
  onHistoryLoaded,
}: {
  state: DesktopMessageWorkspaceState;
  selectedId: string | null;
  setThreadFeedback(message: string): void;
  onHistoryLoaded(conversationId: string): void;
}) {
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [peerReadSequence, setPeerReadSequence] = useState<number | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [historyUnavailable, setHistoryUnavailable] = useState(false);
  const [threadReload, setThreadReload] = useState(0);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [newMessages, setNewMessages] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const selectedIdRef = useRef<string | null>(null);
  const messagesRef = useRef<DirectMessage[]>([]);
  const latestCursorRef = useRef<string | null>(null);
  const messageBusyRef = useRef<string | null>(null);
  const refreshDeltaRef = useRef<((requested?: boolean) => Promise<void>) | null>(null);
  const pendingRefreshRef = useRef(false);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  selectedIdRef.current = selectedId;

  useEffect(() => {
    if (state !== 'ready' || !selectedId) {
      messagesRef.current = [];
      setMessages([]);
      setPeerReadSequence(null);
      setOlderCursor(null);
      latestCursorRef.current = null;
      setLoadingMessages(false);
      setSyncing(false);
      if (!selectedId) setHistoryUnavailable(false);
      return;
    }

    let active = true;
    const conversationId = selectedId;
    messagesRef.current = [];
    setMessages([]);
    setPeerReadSequence(null);
    setOlderCursor(null);
    latestCursorRef.current = null;
    setLoadingMessages(true);
    setHistoryUnavailable(false);
    setThreadFeedback('');
    setLastUpdated(null);
    setNewMessages(false);

    const loadInitial = async () => {
      messageBusyRef.current = conversationId;
      try {
        const page = await invoke<DirectMessagePage>('desktop_direct_message_page', {
          conversationId,
          limit: INITIAL_PAGE_SIZE,
          cursor: null,
          after: null,
        });
        if (!active) return;
        messagesRef.current = [...page.messages].sort((left, right) => left.sequence - right.sequence);
        setMessages(messagesRef.current);
        setPeerReadSequence(page.peerReadSequence);
        setOlderCursor(page.nextCursor);
        latestCursorRef.current = page.latestCursor;
        setHistoryUnavailable(false);
        setLastUpdated(new Date().toISOString());
        onHistoryLoaded(conversationId);
        requestAnimationFrame(() => {
          const element = messageListRef.current;
          if (element) element.scrollTop = element.scrollHeight;
        });
      } catch (error) {
        if (active) {
          setThreadFeedback(readableDirectMessageError(error));
          setHistoryUnavailable(true);
        }
      } finally {
        if (messageBusyRef.current === conversationId) messageBusyRef.current = null;
        if (active) {
          setLoadingMessages(false);
          if (pendingRefreshRef.current) {
            pendingRefreshRef.current = false;
            void refreshDelta(true);
          }
        }
      }
    };

    const refreshDelta = async (requested = false) => {
      if (!active || document.visibilityState !== 'visible') return;
      if (messageBusyRef.current === conversationId) {
        if (requested) pendingRefreshRef.current = true;
        return;
      }
      if (latestCursorRef.current === null) return;
      pendingRefreshRef.current = false;
      messageBusyRef.current = conversationId;
      setSyncing(true);
      try {
        let cursor: string | null = latestCursorRef.current;
        let latest: string | null = cursor;
        let added: DirectMessage[] = [];
        for (let pageNumber = 0; pageNumber < MAX_DELTA_PAGES_PER_REFRESH && cursor; pageNumber += 1) {
          const page: DirectMessagePage = await invoke<DirectMessagePage>('desktop_direct_message_page', {
            conversationId,
            limit: DELTA_PAGE_SIZE,
            cursor: null,
            after: cursor,
          });
          if (!active) return;
          setPeerReadSequence(page.peerReadSequence);
          added = added.concat(page.messages);
          if (page.nextCursor) {
            cursor = page.nextCursor;
            latest = cursor;
          } else {
            cursor = null;
            latest = page.latestCursor;
          }
        }
        const element = messageListRef.current;
        const wasAtBottom = !element || element.scrollHeight - element.scrollTop - element.clientHeight < 72;
        const merged = mergeDirectMessages(messagesRef.current, added);
        const changed = await refreshDesktopDirectMessageChanges(
          conversationId,
          merged.map((message) => message.id),
        );
        if (!active) return;
        const reconciled = mergeDirectMessages(merged, changed);
        messagesRef.current = reconciled;
        setMessages(reconciled);
        latestCursorRef.current = latest;
        if (added.length && wasAtBottom) {
          setNewMessages(false);
          requestAnimationFrame(() => {
            const current = messageListRef.current;
            if (current) current.scrollTop = current.scrollHeight;
          });
        } else if (added.length) {
          setNewMessages(true);
        }
        setThreadFeedback('');
        setLastUpdated(new Date().toISOString());
      } catch (error) {
        if (active) setThreadFeedback(readableDirectMessageError(error));
      } finally {
        if (messageBusyRef.current === conversationId) messageBusyRef.current = null;
        if (active) {
          setSyncing(false);
          if (pendingRefreshRef.current) {
            pendingRefreshRef.current = false;
            void refreshDelta(true);
          }
        }
      }
    };
    refreshDeltaRef.current = refreshDelta;

    void loadInitial();
    const timer = window.setInterval(() => void refreshDelta(), MESSAGE_REFRESH_MS);
    const onVisibility = () => { if (document.visibilityState === 'visible') void refreshDelta(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      if (messageBusyRef.current === conversationId) messageBusyRef.current = null;
      if (refreshDeltaRef.current === refreshDelta) refreshDeltaRef.current = null;
      pendingRefreshRef.current = false;
      messagesRef.current = [];
      latestCursorRef.current = null;
    };
  }, [selectedId, setThreadFeedback, onHistoryLoaded, state, threadReload]);

  const refreshNewMessages = useCallback(() => {
    if (refreshDeltaRef.current) void refreshDeltaRef.current(true);
  }, []);

  async function loadOlder() {
    const conversationId = selectedId;
    const cursor = olderCursor;
    if (!conversationId || !cursor || loadingOlder || messageBusyRef.current === conversationId) return;
    messageBusyRef.current = conversationId;
    setLoadingOlder(true);
    setThreadFeedback('');
    const element = messageListRef.current;
    const oldHeight = element?.scrollHeight ?? 0;
    try {
      const page = await invoke<DirectMessagePage>('desktop_direct_message_page', {
        conversationId,
        limit: INITIAL_PAGE_SIZE,
        cursor,
        after: null,
      });
      if (selectedIdRef.current !== conversationId) return;
      const merged = mergeDirectMessages(messagesRef.current, page.messages);
      messagesRef.current = merged;
      setMessages(merged);
      setPeerReadSequence(page.peerReadSequence);
      setOlderCursor(page.nextCursor);
      requestAnimationFrame(() => {
        const current = messageListRef.current;
        if (current) current.scrollTop += current.scrollHeight - oldHeight;
      });
    } catch (error) {
      if (selectedIdRef.current === conversationId) setThreadFeedback(readableDirectMessageError(error));
    } finally {
      if (messageBusyRef.current === conversationId) messageBusyRef.current = null;
      if (selectedIdRef.current === conversationId) setLoadingOlder(false);
      if (selectedIdRef.current === conversationId && pendingRefreshRef.current) {
        pendingRefreshRef.current = false;
        void refreshDeltaRef.current?.(true);
      }
    }
  }

  const addSentMessage = useCallback((created: DirectMessage) => {
    const merged = mergeDirectMessages(messagesRef.current, [created]);
    messagesRef.current = merged;
    setMessages(merged);
    setLastUpdated(new Date().toISOString());
    requestAnimationFrame(() => {
      const element = messageListRef.current;
      if (element) element.scrollTop = element.scrollHeight;
    });
  }, []);

  const replaceMessage = useCallback((message: DirectMessage) => {
    if (selectedIdRef.current?.toLowerCase() !== message.conversationId.toLowerCase()) return;
    const replaced = mergeDirectMessages(messagesRef.current, [message]);
    if (replaced === messagesRef.current) return;
    messagesRef.current = replaced;
    setMessages(replaced);
  }, []);

  return {
    messages,
    peerReadSequence,
    loadingMessages,
    historyUnavailable,
    loadingOlder,
    olderCursor,
    newMessages,
    lastUpdated,
    syncing,
    messageListRef,
    threadReload,
    addSentMessage,
    replaceMessage,
    loadOlder,
    setThreadReload,
    setNewMessages,
    refreshNewMessages,
  };
}

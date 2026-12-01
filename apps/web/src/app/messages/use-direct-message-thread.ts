import { useEffect, useRef, useState, type ChangeEvent, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import {
  DirectMessagesError,
  directMessagesRequest,
} from './messages-client';
import {
  readCreatedMessage,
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

export function useDirectMessageThread({
  state,
  selectedId,
  setSelectedId,
  setState,
  setFeedback,
  onRefreshConversations,
}: {
  state: ConversationListState;
  selectedId: string | null;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setState: Dispatch<SetStateAction<ConversationListState>>;
  setFeedback: Dispatch<SetStateAction<string>>;
  onRefreshConversations: (silent?: boolean) => Promise<boolean>;
}) {
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [sending, setSending] = useState(false);
  const latestCursorRef = useRef<string | null>(null);
  const messagesRef = useRef<DirectMessage[]>([]);
  const historyRef = useRef<HTMLOListElement | null>(null);
  const selectedIdRef = useRef<string | null>(null);

  selectedIdRef.current = selectedId;

  useEffect(() => {
    if (state !== 'ready' || !selectedId) {
      messagesRef.current = [];
      setMessages([]);
      setOlderCursor(null);
      latestCursorRef.current = null;
      setLoadingMessages(false);
      setHistoryError('');
      return;
    }

    let active = true;
    let inFlight = false;
    let pendingRefresh = false;
    const conversationId = selectedId;
    messagesRef.current = [];
    setMessages([]);
    setOlderCursor(null);
    latestCursorRef.current = null;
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
        setOlderCursor(page.nextCursor);
        latestCursorRef.current = page.latestCursor;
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

    let timer: number | null = null;
    const onVisibility = () => { if (document.visibilityState === 'visible') requestRefresh(); };
    void loadInitial().then((loaded) => {
      if (!active || !loaded) return;
      timer = window.setInterval(requestRefresh, DELTA_REFRESH_MS);
      document.addEventListener('visibilitychange', onVisibility);
    });

    return () => {
      active = false;
      if (timer !== null) window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      if (selectedIdRef.current === conversationId) {
        messagesRef.current = [];
        latestCursorRef.current = null;
      }
    };
  }, [selectedId, state, historyAttempt, setFeedback, setSelectedId, setState]);

  async function loadOlder() {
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
  }

  function onDraftChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const value = event.currentTarget.value;
    if (value.includes('\0')) {
      setFeedback('Messages cannot contain NUL characters.');
      return;
    }
    setFeedback('');
    const chars = Array.from(value);
    setDraft(chars.length > 2_000 ? chars.slice(0, 2_000).join('') : value);
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const conversationId = selectedId;
    const content = draft.trim();
    if (!conversationId || !content || content.includes('\0') || sending) return;
    setSending(true);
    setFeedback('');
    try {
      const result = await directMessagesRequest(
        `/api/direct-messages/conversations/${encodeURIComponent(conversationId)}/messages`,
        'POST',
        { content },
      );
      const created = readCreatedMessage(result, conversationId);
      if (!created) throw new DirectMessagesError('The messages service returned an unexpected response.', 502);
      if (selectedIdRef.current !== conversationId) return;
      const history = historyRef.current;
      const keepAtBottom = history !== null && history.scrollHeight - history.scrollTop - history.clientHeight < 48;
      const merged = mergeBySequence(messagesRef.current, [created]);
      messagesRef.current = merged;
      setMessages(merged);
      if (keepAtBottom) requestAnimationFrame(() => {
        if (historyRef.current) historyRef.current.scrollTop = historyRef.current.scrollHeight;
      });
      setDraft('');
      void onRefreshConversations(true);
    } catch (error) {
      if (error instanceof DirectMessagesError && error.status === 401) setState('signed-out');
      else setFeedback(error instanceof DirectMessagesError ? error.message : 'Message could not be sent. Try again.');
    } finally {
      setSending(false);
    }
  }

  function clearThreadMessages() {
    messagesRef.current = [];
    latestCursorRef.current = null;
    setMessages([]);
  }

  return {
    messages,
    draft,
    olderCursor,
    loadingMessages,
    loadingOlder,
    historyError,
    sending,
    historyRef,
    loadOlder,
    onDraftChange,
    sendMessage,
    retryHistory: () => setHistoryAttempt((attempt) => attempt + 1),
    clearThreadMessages,
  };
}

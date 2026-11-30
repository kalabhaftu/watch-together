'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { BlocksRequestError, blocksRequest, readCreatedBlock } from '../blocks/blocks-client';
import {
  DirectMessagesError,
  directMessagesRequest,
  isDirectMessageUserId,
  readConversationFromResponse,
  readConversationList,
  readCreatedMessage,
  readMessagePage,
  type DirectMessage,
  type DirectMessageSummary,
} from './messages-client';

type State = 'loading' | 'ready' | 'signed-out' | 'unavailable';
const INITIAL_PAGE_SIZE = 30;
const DELTA_PAGE_SIZE = 50;
const DELTA_REFRESH_MS = 20_000;
const CONVERSATION_REFRESH_MS = 60_000;

function messageTime(value: string) {
  return new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}

function previewText(conversation: DirectMessageSummary) {
  return conversation.lastMessage?.content ?? 'No messages yet';
}

function mergeBySequence(current: DirectMessage[], incoming: DirectMessage[]) {
  const known = new Set(current.map((message) => message.id));
  return [...current, ...incoming.filter((message) => !known.has(message.id))]
    .sort((left, right) => left.sequence - right.sequence);
}

export function MessagesPanel({ initialUserId = null }: { initialUserId?: string | null }) {
  const [state, setState] = useState<State>('loading');
  const [conversations, setConversations] = useState<DirectMessageSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [sending, setSending] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [loadError, setLoadError] = useState('');
  const [conversationBusy, setConversationBusy] = useState(false);
  const latestCursorRef = useRef<string | null>(null);
  const messagesRef = useRef<DirectMessage[]>([]);
  const historyRef = useRef<HTMLOListElement | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const openedUserRef = useRef<string | null>(null);

  selectedIdRef.current = selectedId;

  const loadConversations = useCallback(async (silent = false): Promise<boolean> => {
    try {
      const result = await directMessagesRequest('/api/direct-messages/conversations', 'GET');
      const list = readConversationList(result);
      if (!list) throw new DirectMessagesError('The messages service returned an unexpected response.', 502);
      setConversations(list);
      setLoadError('');
      return true;
    } catch (error) {
      if (!silent) setLoadError(error instanceof DirectMessagesError ? error.message : 'Could not load conversations. Try again.');
      if (error instanceof DirectMessagesError && error.status === 401) setState('signed-out');
      return false;
    }
  }, []);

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
  }, [initialUserId]);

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
  }, [selectedId, state, historyAttempt]);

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
      void loadConversations(true);
    } catch (error) {
      if (error instanceof DirectMessagesError && error.status === 401) setState('signed-out');
      else setFeedback(error instanceof DirectMessagesError ? error.message : 'Message could not be sent. Try again.');
    } finally {
      setSending(false);
    }
  }

  async function blockSelectedUser() {
    const conversation = selectedConversation;
    if (!conversation || blocking) return;
    setBlocking(true);
    setFeedback('');
    try {
      const result = await blocksRequest('/api/blocks', 'POST', { userId: conversation.peer.id });
      if (!readCreatedBlock(result)) throw new BlocksRequestError('The block settings service returned an unexpected response.', 502);
      messagesRef.current = [];
      latestCursorRef.current = null;
      setConversations((current) => current.filter((entry) => entry.peer.id !== conversation.peer.id));
      setMessages([]);
      setSelectedId(null);
      setFeedback(`Blocked @${conversation.peer.username}. Your friend links and direct messages are removed; shared room access may still be available.`);
      void loadConversations(true);
    } catch (error) {
      if (error instanceof BlocksRequestError && error.status === 401) setState('signed-out');
      setFeedback(error instanceof BlocksRequestError ? error.message : 'Could not block that account. Try again.');
    } finally {
      setBlocking(false);
    }
  }

  if (state === 'loading') return <p className="auth-status" role="status" aria-live="polite">Loading messages…</p>;
  if (state === 'signed-out') {
    return (
      <div className="auth-result">
        <h2>Sign in to use messages</h2>
        <p>Your private conversations are connected to your account.</p>
        <Link className="button-primary auth-action-link" href={`/login?next=${encodeURIComponent('/messages')}`}>Sign in</Link>
      </div>
    );
  }
  if (state === 'unavailable') {
    return (
      <div className="auth-result" role="status">
        <h2>Messages are unavailable</h2>
        <p>{loadError || 'Could not load conversations.'}</p>
        <button className="button-secondary" type="button" onClick={() => window.location.reload()}>Try again</button>
      </div>
    );
  }

  return (
    <div className="direct-messages-panel">
      <aside className="direct-message-conversations" aria-label="Conversations">
        <div className="direct-message-heading">
          <h2>Conversations</h2>
          <button className="text-action" type="button" onClick={() => void loadConversations()} disabled={conversationBusy}>Refresh</button>
        </div>
        {conversations.length ? (
          <ul className="direct-message-list">
            {conversations.map((conversation) => (
              <li key={conversation.id}>
                <button
                  className={`direct-message-conversation${selectedId === conversation.id ? ' is-selected' : ''}`}
                  type="button"
                  aria-current={selectedId === conversation.id ? 'true' : undefined}
                  onClick={() => { setSelectedId(conversation.id); setFeedback(''); }}
                >
                  <span className="friend-avatar" aria-hidden="true">{conversation.peer.displayName.slice(0, 1).toUpperCase()}</span>
                  <span className="direct-message-conversation-copy">
                    <strong>{conversation.peer.displayName}</strong>
                    <span>@{conversation.peer.username}</span>
                    <span className="direct-message-preview">{previewText(conversation)}</span>
                  </span>
                  {conversation.lastMessage ? <time dateTime={conversation.lastMessage.createdAt}>{messageTime(conversation.lastMessage.createdAt)}</time> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="direct-message-empty">
            <p>No conversations yet.</p>
            <Link href="/friends">Choose a friend to message</Link>
          </div>
        )}
      </aside>

      <section className="direct-message-thread" aria-label={selectedConversation ? `Conversation with ${selectedConversation.peer.displayName}` : 'Message thread'}>
        {selectedConversation ? (
          <>
            <header className="direct-message-thread-heading">
              <div>
                <h2>{selectedConversation.peer.displayName}</h2>
                <p>@{selectedConversation.peer.username} · Private direct messages</p>
              </div>
              <button className="friend-row-action" type="button" onClick={() => void blockSelectedUser()} disabled={blocking || sending} aria-label={`Block @${selectedConversation.peer.username}`}>
                {blocking ? 'Blocking…' : 'Block'}
              </button>
            </header>
            {olderCursor ? (
              <button className="text-action direct-message-older" type="button" onClick={() => void loadOlder()} disabled={loadingOlder}>
                {loadingOlder ? 'Loading…' : 'Load older messages'}
              </button>
            ) : null}
            <ol ref={historyRef} className="direct-message-history" aria-live="polite" aria-busy={loadingMessages}>
              {loadingMessages ? <li className="direct-message-state">Loading conversation…</li> : null}
              {!loadingMessages && messages.length === 0 ? <li className="direct-message-state">No messages yet. Say hello.</li> : null}
              {messages.map((entry) => (
                <li className={`direct-message-bubble${entry.sender.userId === selectedConversation.peer.id ? '' : ' is-mine'}`} key={entry.id}>
                  <div className="direct-message-meta">
                    <strong>{entry.sender.userId === selectedConversation.peer.id ? entry.sender.displayName : 'You'}</strong>
                    <time dateTime={entry.createdAt}>{messageTime(entry.createdAt)}</time>
                  </div>
                  <p>{entry.content}</p>
                </li>
              ))}
            </ol>
            {historyError ? (
              <div className="direct-message-error" role="alert">
                <span>{historyError}</span>
                <button className="text-action" type="button" onClick={() => setHistoryAttempt((attempt) => attempt + 1)}>Try again</button>
              </div>
            ) : null}
            <form className="direct-message-compose" onSubmit={sendMessage}>
              <label htmlFor="directMessageDraft">Message</label>
              <textarea
                id="directMessageDraft"
                value={draft}
                onChange={onDraftChange}
                maxLength={4_000}
                rows={3}
                placeholder={`Message @${selectedConversation.peer.username}`}
                disabled={sending}
              />
              <div className="direct-message-compose-footer">
                <span className="field-hint">Plain text · {Array.from(draft).length}/2,000</span>
                <button className="button-primary" type="submit" disabled={sending || draft.trim().length === 0 || draft.includes('\0') || loadingMessages}>
                  {sending ? 'Sending…' : 'Send'}
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="direct-message-empty direct-message-select-prompt">
            <h2>{conversationBusy ? 'Opening conversation…' : 'Your messages'}</h2>
            <p>Select a conversation or open one from your friends list.</p>
            <Link href="/friends">Go to friends</Link>
          </div>
        )}
        {feedback ? <p className="friend-feedback" role="status" aria-live="polite">{feedback}</p> : null}
        {loadError ? <p className="friend-feedback" role="status">{loadError}</p> : null}
      </section>
    </div>
  );
}

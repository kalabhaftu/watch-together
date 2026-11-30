'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ChangeEvent } from 'react';
import { roomRequest, RoomRequestError } from '../../rooms-client';

type ChatMessage = {
  id: string;
  roomId: string;
  sequence: number;
  sender: { userId: string; username: string; displayName: string };
  content: string;
  createdAt: string;
};

type ChatPage = { messages: ChatMessage[]; nextCursor: string | null; latestCursor: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 30;
const FALLBACK_POLL_INTERVAL_MS = 60_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readMessage(value: unknown, roomId: string): ChatMessage | null {
  if (!isRecord(value) || !isRecord(value.sender)) return null;
  const sender = value.sender;
  if (
    typeof value.id !== 'string' || !UUID_PATTERN.test(value.id) ||
    value.roomId !== roomId ||
    typeof value.sequence !== 'number' || !Number.isSafeInteger(value.sequence) || value.sequence < 1 ||
    typeof sender.userId !== 'string' || !UUID_PATTERN.test(sender.userId) ||
    typeof sender.username !== 'string' || sender.username.length < 1 || sender.username.length > 24 ||
    typeof sender.displayName !== 'string' || sender.displayName.length < 1 || sender.displayName.length > 50 ||
    typeof value.content !== 'string' || Array.from(value.content).length < 1 ||
    Array.from(value.content).length > 2_000 || new TextEncoder().encode(value.content).byteLength > 8_000 ||
    typeof value.createdAt !== 'string' || value.createdAt.length > 40 || !Number.isFinite(Date.parse(value.createdAt))
  ) {
    return null;
  }
  return {
    id: value.id,
    roomId,
    sequence: value.sequence,
    sender: { userId: sender.userId, username: sender.username, displayName: sender.displayName },
    content: value.content,
    createdAt: value.createdAt,
  };
}

function readPage(value: unknown, roomId: string): ChatPage | null {
  if (!isRecord(value) || !Array.isArray(value.messages) || value.messages.length > 50) return null;
  const messages = value.messages.map((entry) => readMessage(entry, roomId));
  const nextCursor = value.nextCursor;
  const latestCursor = value.latestCursor;
  if (
    !messages.every((message): message is ChatMessage => message !== null) ||
    (nextCursor !== null && (typeof nextCursor !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(nextCursor))) ||
    typeof latestCursor !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(latestCursor)
  ) {
    return null;
  }
  return { messages, nextCursor, latestCursor };
}

function readCreatedMessage(value: unknown, roomId: string): ChatMessage | null {
  if (!isRecord(value)) return null;
  return readMessage(value.message, roomId);
}

function compareMessages(a: ChatMessage, b: ChatMessage) {
  return a.sequence - b.sequence;
}

function messageTime(value: string) {
  return new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}

export function ChatPanel({ roomId }: { roomId: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [message, setMessage] = useState('');
  const [signedOut, setSignedOut] = useState(false);
  const [accessRevoked, setAccessRevoked] = useState(false);
  const [connected, setConnected] = useState(false);
  const [streamState, setStreamState] = useState<'connecting' | 'live' | 'reconnecting' | 'fallback' | 'paused'>('connecting');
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
  const eventSourceRef = useRef<EventSource | null>(null);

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
      if (error instanceof RoomRequestError && error.status === 401) {
        signedOutRef.current = true;
        setSignedOut(true);
        setConnected(false);
        setStreamState('paused');
        eventSourceRef.current?.close();
        eventSourceRef.current = null;
        setMessage('Your sign-in expired.');
      } else if (error instanceof RoomRequestError && error.status === 404) {
        accessRevokedRef.current = true;
        setAccessRevoked(true);
        setConnected(false);
        setStreamState('paused');
        eventSourceRef.current?.close();
        eventSourceRef.current = null;
        setMessage('Your access to this room has ended.');
      } else {
        setMessage(error instanceof RoomRequestError ? error.message : 'Chat could not be reached.');
      }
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
  }, [mergeMessages, roomId]);

  useEffect(() => {
    activeRef.current = true;
    void refresh(true);
    let source: EventSource | null = null;
    let disposed = false;

    const closeStream = () => {
      const stream = source ?? eventSourceRef.current;
      source = null;
      stream?.close();
      if (eventSourceRef.current === stream) eventSourceRef.current = null;
    };

    const openStream = () => {
      if (disposed || !activeRef.current || signedOutRef.current || accessRevokedRef.current) return;
      if (document.visibilityState !== 'visible') {
        setStreamState('paused');
        return;
      }
      if (typeof EventSource === 'undefined') {
        setStreamState('fallback');
        return;
      }
      if (source) return;

      setStreamState('connecting');
      source = new EventSource(`/api/rooms/${encodeURIComponent(roomId)}/playback/events`, { withCredentials: true });
      eventSourceRef.current = source;
      const stream = source;
      stream.onopen = () => {
        if (disposed || source !== stream || signedOutRef.current || accessRevokedRef.current) return;
        setStreamState('live');
        // The database cursor is the recovery point; SSE event IDs are process-local.
        void refresh();
      };
      stream.onerror = () => {
        if (!disposed && source === stream && !signedOutRef.current && !accessRevokedRef.current) {
          setStreamState('reconnecting');
        }
      };
      stream.addEventListener('messages', (event) => {
        if (disposed || source !== stream) return;
        const data = (event as MessageEvent<string>).data;
        if (typeof data !== 'string' || data.length > 256) return;
        try {
          const payload: unknown = JSON.parse(data);
          if (
            isRecord(payload) && typeof payload.latestMessageSequence === 'number' &&
            Number.isSafeInteger(payload.latestMessageSequence) && payload.latestMessageSequence > 0
          ) {
            void refresh();
          }
        } catch {
          // Ignore malformed transient notifications; the slow delta poll recovers messages.
        }
      });
      stream.addEventListener('access-revoked', () => {
        if (disposed || source !== stream) return;
        accessRevokedRef.current = true;
        setAccessRevoked(true);
        setConnected(false);
        setMessage('Your access to this room has ended.');
        setStreamState('paused');
        closeStream();
      });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        openStream();
        void refresh();
      } else {
        closeStream();
        setStreamState('paused');
      }
    };

    openStream();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, FALLBACK_POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      disposed = true;
      activeRef.current = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      closeStream();
    };
  }, [refresh]);

  useEffect(() => {
    if (!atBottomRef.current) return;
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages]);

  async function loadOlder() {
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
      if (error instanceof RoomRequestError && error.status === 401) {
        signedOutRef.current = true;
        setSignedOut(true);
        setConnected(false);
        setStreamState('paused');
        eventSourceRef.current?.close();
        eventSourceRef.current = null;
        setMessage('Your sign-in expired.');
      } else if (error instanceof RoomRequestError && error.status === 404) {
        accessRevokedRef.current = true;
        setAccessRevoked(true);
        setConnected(false);
        setStreamState('paused');
        eventSourceRef.current?.close();
        eventSourceRef.current = null;
        setMessage('Your access to this room has ended.');
      } else {
        setMessage(error instanceof RoomRequestError ? error.message : 'Older messages could not be loaded.');
      }
    } finally {
      setLoadingOlder(false);
    }
  }

  function onScroll() {
    const element = scrollRef.current;
    if (!element) return;
    atBottomRef.current = element.scrollHeight - element.clientHeight - element.scrollTop < 48;
    if (atBottomRef.current) setUnreadCount(0);
  }

  function onDraftChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const chars = Array.from(event.currentTarget.value);
    setDraft(chars.length > 2_000 ? chars.slice(0, 2_000).join('') : event.currentTarget.value);
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || sending || signedOut || accessRevoked) return;
    setSending(true);
    setMessage('');
    try {
      const result = await roomRequest('/api/rooms/' + encodeURIComponent(roomId) + '/messages', 'POST', { content });
      const created = readCreatedMessage(result, roomId);
      if (!created) throw new RoomRequestError('The chat service returned an unexpected response.', 502);
      mergeMessages([created], 'send');
      setDraft('');
      setConnected(true);
      // The POST response has no opaque delta cursor, so reconcile it through message history.
      void refresh();
    } catch (error) {
      if (error instanceof RoomRequestError && error.status === 401) {
        signedOutRef.current = true;
        setSignedOut(true);
        setConnected(false);
        setStreamState('paused');
        eventSourceRef.current?.close();
        eventSourceRef.current = null;
        setMessage('Your sign-in expired.');
      } else if (error instanceof RoomRequestError && error.status === 404) {
        accessRevokedRef.current = true;
        setAccessRevoked(true);
        setConnected(false);
        setStreamState('paused');
        eventSourceRef.current?.close();
        eventSourceRef.current = null;
        setMessage('Your access to this room has ended.');
      } else {
        setMessage(error instanceof RoomRequestError ? error.message : 'Message could not be sent. Try again.');
      }
    } finally {
      setSending(false);
    }
  }

  const connectionLabel = loading
    ? 'Connecting'
    : !connected
    ? 'Offline'
    : streamState === 'live'
      ? 'Live updates'
      : streamState === 'paused'
        ? 'Paused'
        : streamState === 'fallback'
          ? 'Checking every minute'
          : streamState === 'connecting'
            ? 'Connecting'
            : 'Reconnecting';

  return (
    <section className="room-chat" aria-labelledby="chat-title">
      <div className="room-section-heading">
        <div>
          <h3 id="chat-title">Room chat</h3>
          <p>Private to room members. New messages arrive live, with a quiet history check each minute to catch missed events.</p>
        </div>
        <span className={'chat-connection' + (connected && streamState === 'live' ? ' chat-connected' : '')} role="status">
          <span className="badge-dot" aria-hidden="true" />
          {connectionLabel}
        </span>
      </div>

      <div className="chat-history" ref={scrollRef} onScroll={onScroll} role="region" aria-label="Room messages">
        {olderCursor ? (
          <button className="button-secondary chat-older-button" type="button" onClick={() => void loadOlder()} disabled={loadingOlder}>
            {loadingOlder ? 'Loading…' : 'Load earlier messages'}
          </button>
        ) : null}
        {loading ? <p className="room-empty">Loading chat…</p> : null}
        {!loading && messages.length === 0 ? <p className="room-empty">No messages yet. Start the conversation.</p> : null}
        <ol className="chat-message-list">
          {messages.map((item) => (
            <li className="chat-message" key={item.id}>
              <span className="chat-avatar" aria-hidden="true">{item.sender.displayName.slice(0, 1).toUpperCase()}</span>
              <div className="chat-message-body">
                <div className="chat-message-heading">
                  <strong>{item.sender.displayName}</strong>
                  <span>@{item.sender.username}</span>
                  <time dateTime={item.createdAt}>{messageTime(item.createdAt)}</time>
                </div>
                <p>{item.content}</p>
              </div>
            </li>
          ))}
        </ol>
        {unreadCount > 0 ? (
          <button className="chat-new-messages" type="button" onClick={() => {
            atBottomRef.current = true;
            setUnreadCount(0);
            if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
          }}>
            {unreadCount} new {unreadCount === 1 ? 'message' : 'messages'} · Jump to latest
          </button>
        ) : null}
      </div>

      {message ? (
        <p className="form-message" role="status">
          {message}
          {signedOut ? <> <Link href={'/login?next=' + encodeURIComponent('/rooms/' + roomId)}>Sign in</Link></> : null}
          {accessRevoked ? <> <Link href="/rooms">Back to rooms</Link></> : null}
          {!connected && !signedOut && !accessRevoked ? <> <button className="text-button" type="button" onClick={() => void refresh()}>Retry</button></> : null}
        </p>
      ) : null}

      <form className="chat-compose" onSubmit={sendMessage}>
        <label className="visually-hidden" htmlFor="roomChatDraft">Write a message</label>
        <textarea
          id="roomChatDraft"
          value={draft}
          onChange={onDraftChange}
          placeholder="Message the room…"
          rows={2}
          maxLength={4_000}
          disabled={sending || signedOut || accessRevoked}
        />
        <div className="chat-compose-footer">
          <span className="field-hint">{Array.from(draft).length} / 2,000</span>
          <button className="button-primary" type="submit" disabled={!draft.trim() || sending || signedOut || accessRevoked}>
            {sending ? 'Sending…' : 'Send'}
          </button>
        </div>
      </form>
    </section>
  );
}

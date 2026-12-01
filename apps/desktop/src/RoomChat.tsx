import { invoke } from '@tauri-apps/api/core';
import { useEffect, useRef, useState, type FormEvent } from 'react';

type RoomMessage = {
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

type SyncState = 'loading' | 'ready' | 'catching-up' | 'reconnecting' | 'unavailable';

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

function messageTime(value: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? 'Unknown time'
    : new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(parsed);
}

function nearBottom(element: HTMLDivElement): boolean {
  return element.scrollHeight - element.scrollTop - element.clientHeight < 72;
}

export function RoomChat({ roomId }: { roomId: string }) {
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [syncState, setSyncState] = useState<SyncState>('loading');
  const [chatError, setChatError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [canLoadEarlier, setCanLoadEarlier] = useState(false);
  const [newMessages, setNewMessages] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<RoomMessage[]>([]);
  const latestCursorRef = useRef<string | null>(null);
  const olderCursorRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);
  const sendInFlightRef = useRef(false);
  const refreshRef = useRef<(() => void) | null>(null);

  function applyMessages(incoming: RoomMessage[], autoScroll: boolean) {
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
        if (current) current.scrollTop = current.scrollHeight;
      });
    } else if (incoming.length > 0 && autoScroll) {
      setNewMessages(true);
    }
  }

  async function loadInitial(disposed: () => boolean) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setRefreshing(true);
    setSyncState('loading');
    try {
      const page = await invoke<MessagePage>('desktop_room_messages', { roomId, cursor: null, after: null });
      if (disposed()) return;
      if (!Array.isArray(page.messages) || page.messages.length > MAX_MESSAGES_PER_PAGE || !page.latestCursor) {
        throw new Error('The chat service returned an invalid message page.');
      }
      messagesRef.current = mergeMessages([], page.messages);
      setMessages(messagesRef.current);
      latestCursorRef.current = page.latestCursor;
      olderCursorRef.current = page.nextCursor;
      setCanLoadEarlier(page.nextCursor !== null);
      setSyncState('ready');
      setChatError('');
      setLastUpdated(new Date().toISOString());
      requestAnimationFrame(() => {
        const current = messageListRef.current;
        if (current) current.scrollTop = current.scrollHeight;
      });
    } catch (cause) {
      if (!disposed()) {
        setSyncState('unavailable');
        setChatError(chatErrorMessage(cause));
      }
    } finally {
      inFlightRef.current = false;
      setRefreshing(false);
    }
  }

  useEffect(() => {
    let disposed = false;
    messagesRef.current = [];
    latestCursorRef.current = null;
    olderCursorRef.current = null;
    inFlightRef.current = false;
    setMessages([]);
    setSyncState('loading');
    setChatError('');
    setCanLoadEarlier(false);
    setNewMessages(false);
    setLastUpdated(null);

    const isDisposed = () => disposed;
    const refresh = async () => {
      if (disposed || document.visibilityState !== 'visible' || inFlightRef.current) return;
      if (!latestCursorRef.current) {
        await loadInitial(isDisposed);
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
          if (disposed) return;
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
        setChatError('');
        setLastUpdated(new Date().toISOString());
      } catch (cause) {
        if (!disposed) {
          setSyncState('reconnecting');
          setChatError(chatErrorMessage(cause));
        }
      } finally {
        inFlightRef.current = false;
        setRefreshing(false);
      }
    };

    refreshRef.current = () => { void refresh(); };
    void loadInitial(isDisposed);
    const timer = window.setInterval(() => void refresh(), REFRESH_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      disposed = true;
      refreshRef.current = null;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // This view is intentionally bound to one room and is remounted when the selected room changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  async function loadEarlier() {
    const cursor = olderCursorRef.current;
    if (!cursor || inFlightRef.current || loadingEarlier) return;
    inFlightRef.current = true;
    setLoadingEarlier(true);
    setRefreshing(true);
    setChatError('');
    const element = messageListRef.current;
    const oldHeight = element?.scrollHeight ?? 0;
    try {
      const page = await invoke<MessagePage>('desktop_room_messages', { roomId, cursor, after: null });
      if (!Array.isArray(page.messages) || page.messages.length > MAX_MESSAGES_PER_PAGE || !page.latestCursor) {
        throw new Error('The chat service returned an invalid message page.');
      }
      applyMessages(page.messages, false);
      olderCursorRef.current = page.nextCursor;
      setCanLoadEarlier(page.nextCursor !== null);
      requestAnimationFrame(() => {
        const current = messageListRef.current;
        if (current) current.scrollTop += current.scrollHeight - oldHeight;
      });
    } catch (cause) {
      setChatError(chatErrorMessage(cause));
    } finally {
      inFlightRef.current = false;
      setLoadingEarlier(false);
      setRefreshing(false);
    }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft;
    const characterCount = Array.from(content).length;
    if (!content.trim() || characterCount > 2_000 || content.includes('\0') || sendInFlightRef.current) return;
    sendInFlightRef.current = true;
    setSending(true);
    setChatError('');
    try {
      const result = await invoke<{ message: RoomMessage }>('desktop_post_room_message', { roomId, content });
      if (!result?.message || result.message.roomId.toLowerCase() !== roomId.toLowerCase()) {
        throw new Error('The chat service returned an invalid message.');
      }
      applyMessages([result.message], true);
      setDraft('');
      setSyncState('ready');
      setChatError('');
      setLastUpdated(new Date().toISOString());
    } catch (cause) {
      setChatError(chatErrorMessage(cause));
    } finally {
      sendInFlightRef.current = false;
      setSending(false);
    }
  }

  const isValidDraft = draft.trim().length > 0 && Array.from(draft).length <= 2_000 && !draft.includes('\0');
  const count = Array.from(draft).length;

  return (
    <article className="room-chat-card" aria-labelledby="desktop-chat-title">
      <div className="chat-card-heading">
        <div>
          <p className="eyebrow">Room conversation</p>
          <h2 id="desktop-chat-title">Chat</h2>
        </div>
        <div className="chat-card-actions">
          <span className={`chat-sync-state chat-sync-${syncState}`} role="status" aria-live="polite">
            {syncState === 'loading' ? 'Loading' : syncState === 'ready' ? 'Up to date' : syncState === 'catching-up' ? 'Catching up' : syncState === 'reconnecting' ? 'Reconnecting' : 'Unavailable'}
          </span>
          <button className="text-button" type="button" onClick={() => refreshRef.current?.()} disabled={refreshing}>{loadingEarlier ? 'Loading history…' : refreshing ? 'Refreshing…' : 'Refresh'}</button>
        </div>
      </div>
      <p className="chat-refresh-hint">
        Plain text only · refreshes every 15 seconds while this room is visible{lastUpdated ? ` · updated ${messageTime(lastUpdated)}` : ''}
      </p>
      {chatError ? <p className="chat-error" role="alert">{chatError}</p> : null}
      <div className="chat-history-toolbar">
        {canLoadEarlier ? (
          <button className="text-button" type="button" onClick={() => void loadEarlier()} disabled={loadingEarlier || inFlightRef.current}>
            {loadingEarlier ? 'Loading earlier…' : 'Load earlier messages'}
          </button>
        ) : <span className="chat-history-label">{messages.length ? 'Recent messages' : 'Start the conversation'}</span>}
        {newMessages ? <button className="text-button chat-jump-latest" type="button" onClick={() => {
          const list = messageListRef.current;
          if (list) list.scrollTop = list.scrollHeight;
          setNewMessages(false);
        }}>Jump to latest</button> : null}
      </div>
      <div className="chat-message-list" ref={messageListRef} role="log" aria-live="polite" aria-relevant="additions" aria-label="Room messages">
        {messages.length ? messages.map((message) => (
          <div className="chat-message" key={message.sequence}>
            <span className="chat-avatar" aria-hidden="true">{message.sender.displayName.slice(0, 1).toUpperCase()}</span>
            <div className="chat-message-content">
              <div className="chat-message-meta">
                <strong>{message.sender.displayName}</strong>
                <span>@{message.sender.username}</span>
                <time dateTime={message.createdAt}>{messageTime(message.createdAt)}</time>
              </div>
              <p>{message.content}</p>
            </div>
          </div>
        )) : (
          <p className="chat-empty" role="status">{syncState === 'loading' ? 'Loading recent messages…' : 'No messages yet. Say hello to your room.'}</p>
        )}
      </div>
      <form className="chat-compose-form" onSubmit={(event) => void sendMessage(event)}>
        <label className="sr-only" htmlFor={`desktop-chat-${roomId}`}>Message</label>
        <textarea
          id={`desktop-chat-${roomId}`}
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
          placeholder="Write a message…"
          maxLength={4_000}
          rows={3}
          disabled={syncState === 'unavailable'}
        />
        <p className="chat-mention-hint">Use @username to mention a room member.</p>
        <div className="chat-compose-footer">
          <span className={count > 2_000 ? 'chat-character-count chat-character-count-error' : 'chat-character-count'}>{count.toLocaleString()} / 2,000</span>
          <button className="primary-button" type="submit" disabled={!isValidDraft || sending || syncState === 'unavailable'}>
            {sending ? 'Sending…' : 'Send message'}
          </button>
        </div>
      </form>
    </article>
  );
}

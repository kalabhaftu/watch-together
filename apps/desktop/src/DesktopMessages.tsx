import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';

type Person = { id: string; username: string; displayName: string };
type Friend = Person & { statusText: string | null };
type BlockedAccount = { userId: string; username: string; displayName: string; blockedAt: string };
type DirectMessageSummary = {
  id: string;
  peer: Person;
  lastMessage: null | { id: string; senderId: string; content: string; createdAt: string; sequence: number };
};
type DirectMessage = {
  id: string;
  conversationId: string;
  sequence: number;
  sender: { userId: string; username: string; displayName: string };
  content: string;
  createdAt: string;
};
type MessagePage = { messages: DirectMessage[]; nextCursor: string | null; latestCursor: string };
type WorkspaceState = 'loading' | 'ready' | 'unavailable';

const INITIAL_PAGE_SIZE = 30;
const DELTA_PAGE_SIZE = 50;
const MAX_DELTA_PAGES_PER_REFRESH = 3;
const MESSAGE_REFRESH_MS = 20_000;
const SIDEBAR_REFRESH_MS = 60_000;

function mergeMessages(current: DirectMessage[], incoming: DirectMessage[]): DirectMessage[] {
  const bySequence = new Map(current.map((message) => [message.sequence, message]));
  let changed = false;
  for (const message of incoming) {
    if (bySequence.get(message.sequence)?.id !== message.id) changed = true;
    bySequence.set(message.sequence, message);
  }
  return changed ? [...bySequence.values()].sort((left, right) => left.sequence - right.sequence) : current;
}

function timeLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Unknown time'
    : new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
}

function readableError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The messages service could not complete the request.';
}

export function DesktopMessages() {
  const [state, setState] = useState<WorkspaceState>('loading');
  const [friends, setFriends] = useState<Friend[]>([]);
  const [conversations, setConversations] = useState<DirectMessageSummary[]>([]);
  const [blocks, setBlocks] = useState<BlockedAccount[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [friendId, setFriendId] = useState('');
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [workspaceError, setWorkspaceError] = useState('');
  const [blockFeedback, setBlockFeedback] = useState('');
  const [threadFeedback, setThreadFeedback] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [blockActionId, setBlockActionId] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [historyUnavailable, setHistoryUnavailable] = useState(false);
  const [threadReload, setThreadReload] = useState(0);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [newMessages, setNewMessages] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const selectedIdRef = useRef<string | null>(null);
  const messagesRef = useRef<DirectMessage[]>([]);
  const latestCursorRef = useRef<string | null>(null);
  const messageBusyRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  selectedIdRef.current = selectedId;

  const loadWorkspace = useCallback(async (silent = false): Promise<boolean> => {
    if (!silent) setState('loading');
    setRefreshing(true);
    try {
      const [friendResult, conversationResult, blockResult] = await Promise.all([
        invoke<{ friends: Array<Friend & { createdAt: string; presence: { status: 'online' | 'offline'; lastSeenAt: string | null } }> }>('desktop_list_friends'),
        invoke<{ conversations: DirectMessageSummary[] }>('desktop_list_direct_conversations'),
        invoke<{ blocks: BlockedAccount[] }>('desktop_list_blocks'),
      ]);
      if (!mountedRef.current) return false;
      if (!Array.isArray(friendResult.friends) || !Array.isArray(conversationResult.conversations) || !Array.isArray(blockResult.blocks)) {
        throw new Error('The messages service returned an unexpected response.');
      }
      setFriends(friendResult.friends.map(({ id, username, displayName, statusText }) => ({ id, username, displayName, statusText })));
      setConversations(conversationResult.conversations);
      setBlocks(blockResult.blocks);
      if (selectedIdRef.current && !conversationResult.conversations.some((conversation) => conversation.id === selectedIdRef.current)) {
        setSelectedId(null);
        setThreadFeedback('');
        setHistoryUnavailable(false);
      }
      setState('ready');
      setWorkspaceError('');
      return true;
    } catch (error) {
      if (mountedRef.current) {
        setWorkspaceError(readableError(error));
        if (!silent) setState('unavailable');
      }
      return false;
    } finally {
      if (mountedRef.current) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void loadWorkspace();
    return () => { mountedRef.current = false; };
  }, [loadWorkspace]);

  useEffect(() => {
    if (state !== 'ready') return;
    let inFlight = false;
    const refresh = async () => {
      if (inFlight || document.visibilityState !== 'visible') return;
      inFlight = true;
      await loadWorkspace(true);
      inFlight = false;
    };
    const onVisibility = () => { if (document.visibilityState === 'visible') void refresh(); };
    const timer = window.setInterval(() => void refresh(), SIDEBAR_REFRESH_MS);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [loadWorkspace, state]);

  useEffect(() => {
    if (state !== 'ready' || !selectedId) {
      messagesRef.current = [];
      setMessages([]);
      setOlderCursor(null);
      latestCursorRef.current = null;
      setLoadingMessages(false);
      setSyncing(false);
      return;
    }

    let active = true;
    const conversationId = selectedId;
    messagesRef.current = [];
    setMessages([]);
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
        const page = await invoke<MessagePage>('desktop_direct_message_page', {
          conversationId,
          limit: INITIAL_PAGE_SIZE,
          cursor: null,
          after: null,
        });
        if (!active) return;
        messagesRef.current = [...page.messages].sort((left, right) => left.sequence - right.sequence);
        setMessages(messagesRef.current);
        setOlderCursor(page.nextCursor);
        latestCursorRef.current = page.latestCursor;
        setHistoryUnavailable(false);
        setLastUpdated(new Date().toISOString());
        requestAnimationFrame(() => {
          const element = messageListRef.current;
          if (element) element.scrollTop = element.scrollHeight;
        });
      } catch (error) {
        if (active) {
          setThreadFeedback(readableError(error));
          setHistoryUnavailable(true);
        }
      } finally {
        if (messageBusyRef.current === conversationId) messageBusyRef.current = null;
        if (active) setLoadingMessages(false);
      }
    };

    const refreshDelta = async () => {
      if (!active || inFlightConversation(conversationId) || document.visibilityState !== 'visible' || latestCursorRef.current === null) return;
      messageBusyRef.current = conversationId;
      setSyncing(true);
      try {
        let cursor: string | null = latestCursorRef.current;
        let latest = cursor;
        let added: DirectMessage[] = [];
        for (let pageNumber = 0; pageNumber < MAX_DELTA_PAGES_PER_REFRESH && cursor; pageNumber += 1) {
          const page = await invoke<MessagePage>('desktop_direct_message_page', {
            conversationId,
            limit: DELTA_PAGE_SIZE,
            cursor: null,
            after: cursor,
          });
          if (!active) return;
          added = added.concat(page.messages);
          if (page.nextCursor) {
            cursor = page.nextCursor;
            latest = cursor;
          } else {
            cursor = null;
            latest = page.latestCursor;
          }
        }
        latestCursorRef.current = latest;
        const element = messageListRef.current;
        const wasAtBottom = !element || element.scrollHeight - element.scrollTop - element.clientHeight < 72;
        const merged = mergeMessages(messagesRef.current, added);
        messagesRef.current = merged;
        setMessages(merged);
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
        if (active) setThreadFeedback(readableError(error));
      } finally {
        if (messageBusyRef.current === conversationId) messageBusyRef.current = null;
        if (active) setSyncing(false);
      }
    };

    function inFlightConversation(id: string) {
      return messageBusyRef.current === id;
    }

    void loadInitial();
    const timer = window.setInterval(() => void refreshDelta(), MESSAGE_REFRESH_MS);
    const onVisibility = () => { if (document.visibilityState === 'visible') void refreshDelta(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      if (messageBusyRef.current === conversationId) messageBusyRef.current = null;
      messagesRef.current = [];
      latestCursorRef.current = null;
    };
  }, [selectedId, state, threadReload]);

  async function startConversation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const peer = friends.find((friend) => friend.id === friendId);
    if (!peer || starting) return;
    setStarting(true);
    setThreadFeedback('');
    try {
      const result = await invoke<{ conversation: DirectMessageSummary }>('desktop_open_direct_conversation', { userId: peer.id });
      const opened = result.conversation;
      setConversations((current) => [opened, ...current.filter((entry) => entry.id !== opened.id)]);
      setSelectedId(opened.id);
      setFriendId('');
    } catch (error) {
      setThreadFeedback(readableError(error));
    } finally {
      setStarting(false);
    }
  }

  async function blockAccount(account: Person) {
    if (blockActionId) return;
    setBlockActionId(account.id);
    setBlockFeedback('');
    try {
      const result = await invoke<{ block: BlockedAccount }>('desktop_create_block', { userId: account.id });
      setBlocks((current) => [result.block, ...current.filter((entry) => entry.userId !== account.id)]);
      setFriends((current) => current.filter((friend) => friend.id !== account.id));
      setConversations((current) => current.filter((conversation) => conversation.peer.id !== account.id));
      if (conversations.some((conversation) => conversation.id === selectedId && conversation.peer.id === account.id)) {
        setSelectedId(null);
        setDraft('');
      }
      if (friendId === account.id) setFriendId('');
      setBlockFeedback(`Blocked @${account.username}. The friendship and pending requests were removed; shared rooms remain unchanged.`);
      await loadWorkspace(true);
    } catch (error) {
      setBlockFeedback(readableError(error));
    } finally {
      setBlockActionId(null);
    }
  }

  async function unblockAccount(account: BlockedAccount) {
    if (blockActionId) return;
    setBlockActionId(account.userId);
    setBlockFeedback('');
    try {
      await invoke<{ removed: true }>('desktop_remove_block', { userId: account.userId });
      setBlocks((current) => current.filter((entry) => entry.userId !== account.userId));
      setBlockFeedback(`Unblocked @${account.username}. Friendship and requests were not restored.`);
      await loadWorkspace(true);
    } catch (error) {
      setBlockFeedback(readableError(error));
    } finally {
      setBlockActionId(null);
    }
  }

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
      const page = await invoke<MessagePage>('desktop_direct_message_page', {
        conversationId,
        limit: INITIAL_PAGE_SIZE,
        cursor,
        after: null,
      });
      if (selectedIdRef.current !== conversationId) return;
      const merged = mergeMessages(messagesRef.current, page.messages);
      messagesRef.current = merged;
      setMessages(merged);
      setOlderCursor(page.nextCursor);
      requestAnimationFrame(() => {
        const current = messageListRef.current;
        if (current) current.scrollTop += current.scrollHeight - oldHeight;
      });
    } catch (error) {
      if (selectedIdRef.current === conversationId) setThreadFeedback(readableError(error));
    } finally {
      if (messageBusyRef.current === conversationId) messageBusyRef.current = null;
      if (selectedIdRef.current === conversationId) setLoadingOlder(false);
    }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const conversationId = selectedId;
    const content = draft.trim();
    if (!conversationId || !content || Array.from(content).length > 2_000 || content.includes('\0') || sending) return;
    setSending(true);
    setThreadFeedback('');
    try {
      const result = await invoke<{ message: DirectMessage }>('desktop_post_direct_message', { conversationId, content });
      if (selectedIdRef.current !== conversationId) return;
      const created = result.message;
      const merged = mergeMessages(messagesRef.current, [created]);
      messagesRef.current = merged;
      setMessages(merged);
      setDraft('');
      setThreadFeedback('');
      setLastUpdated(new Date().toISOString());
      setConversations((current) => {
        const existing = current.find((entry) => entry.id === conversationId);
        if (!existing) return current;
        const updated = {
          ...existing,
          lastMessage: {
            id: created.id,
            senderId: created.sender.userId,
            content: Array.from(created.content).slice(0, 240).join(''),
            createdAt: created.createdAt,
            sequence: created.sequence,
          },
        };
        return [updated, ...current.filter((entry) => entry.id !== conversationId)];
      });
      requestAnimationFrame(() => {
        const element = messageListRef.current;
        if (element) element.scrollTop = element.scrollHeight;
      });
    } catch (error) {
      setThreadFeedback(readableError(error));
    } finally {
      setSending(false);
    }
  }

  const selectedConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === selectedId) ?? null,
    [conversations, selectedId],
  );
  const selectedFriend = friends.find((friend) => friend.id === friendId) ?? null;
  const isValidDraft = draft.trim().length > 0 && Array.from(draft).length <= 2_000 && !draft.includes('\0');

  if (state === 'loading') {
    return <p className="loading-inline" role="status">Loading friends and conversations…</p>;
  }
  if (state === 'unavailable') {
    return (
      <div className="desktop-messages-unavailable" role="status">
        <h2>Messages are unavailable</h2>
        <p>{workspaceError}</p>
        <button className="secondary-button" type="button" onClick={() => void loadWorkspace()}>Try again</button>
      </div>
    );
  }

  return (
    <div className="desktop-messages">
      <aside className="desktop-conversation-sidebar" aria-label="Direct messages">
        <div className="desktop-dm-heading">
          <div><p className="eyebrow">Private conversations</p><h2>Messages</h2></div>
          <button className="text-button" type="button" onClick={() => void loadWorkspace(true)} disabled={refreshing}>{refreshing ? 'Refreshing…' : 'Refresh'}</button>
        </div>
        <form className="desktop-dm-start-form" onSubmit={(event) => void startConversation(event)}>
          <label htmlFor="desktop-message-friend">Message a friend</label>
          <select id="desktop-message-friend" value={friendId} onChange={(event) => setFriendId(event.currentTarget.value)} disabled={friends.length === 0 || starting}>
            <option value="">{friends.length ? 'Choose a friend' : 'No friends yet'}</option>
            {friends.map((friend) => <option value={friend.id} key={friend.id}>{friend.displayName} · @{friend.username}{friend.statusText ? ` · ${friend.statusText}` : ''}</option>)}
          </select>
          <button className="primary-button full-width" type="submit" disabled={!selectedFriend || starting}>
            {starting ? 'Opening…' : 'Open conversation'}
          </button>
          {selectedFriend ? (
            <button className="quiet-danger-button desktop-block-action" type="button" onClick={() => void blockAccount(selectedFriend)} disabled={blockActionId !== null}>
              {blockActionId === selectedFriend.id ? 'Blocking…' : `Block @${selectedFriend.username}`}
            </button>
          ) : null}
          {friends.length === 0 ? <p className="field-hint">Only mutual friends can message. Add friends from the web friends page first.</p> : null}
        </form>
        {workspaceError ? <p className="desktop-dm-feedback" role="status">{workspaceError}</p> : null}
        {blockFeedback ? <p className="desktop-dm-feedback desktop-block-feedback" role="status" aria-live="polite">{blockFeedback}</p> : null}
        <div className="desktop-conversation-list-heading"><h3>Conversations</h3><span>{conversations.length}</span></div>
        {conversations.length ? (
          <ul className="desktop-conversation-list">
            {conversations.map((conversation) => (
              <li key={conversation.id}>
                <button
                  className={`desktop-conversation-item${selectedId === conversation.id ? ' is-selected' : ''}`}
                  type="button"
                  aria-current={selectedId === conversation.id ? 'page' : undefined}
                  onClick={() => { setSelectedId(conversation.id); setThreadFeedback(''); }}
                >
                  <span className="avatar" aria-hidden="true">{conversation.peer.displayName.slice(0, 1).toUpperCase()}</span>
                  <span className="desktop-conversation-copy">
                    <strong>{conversation.peer.displayName}</strong>
                    <span>@{conversation.peer.username}</span>
                    {friends.find((friend) => friend.id === conversation.peer.id)?.statusText ? (
                      <span className="desktop-conversation-status">{friends.find((friend) => friend.id === conversation.peer.id)?.statusText}</span>
                    ) : null}
                    <span className="desktop-conversation-preview">{conversation.lastMessage?.content ?? 'No messages yet'}</span>
                  </span>
                  {conversation.lastMessage ? <time dateTime={conversation.lastMessage.createdAt}>{timeLabel(conversation.lastMessage.createdAt)}</time> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="desktop-message-empty"><p>No conversations yet.</p><span>Choose a friend above to start one.</span></div>
        )}
        <section className="desktop-blocked-section" aria-labelledby="desktop-blocked-title">
          <div className="desktop-conversation-list-heading"><h3 id="desktop-blocked-title">Blocked accounts</h3><span>{blocks.length}</span></div>
          <p className="desktop-blocked-description">Blocked accounts cannot message you or see your presence and shared-room chat. They remain in any rooms you share.</p>
          {blocks.length ? (
            <ul className="desktop-blocked-list">
              {blocks.map((account) => (
                <li key={account.userId}>
                  <span className="desktop-blocked-account"><strong>{account.displayName}</strong><small>@{account.username}</small></span>
                  <button className="text-button" type="button" onClick={() => void unblockAccount(account)} disabled={blockActionId !== null}>
                    {blockActionId === account.userId ? 'Unblocking…' : 'Unblock'}
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="desktop-blocked-empty">No blocked accounts.</p>}
        </section>
      </aside>

      <section className="desktop-direct-thread" aria-label={selectedConversation ? `Conversation with ${selectedConversation.peer.displayName}` : 'Direct message thread'}>
        {selectedConversation ? (
          <>
            <header className="desktop-direct-thread-heading">
              <div><h2>{selectedConversation.peer.displayName}</h2><p>@{selectedConversation.peer.username} · Direct messages are available to mutual friends.</p></div>
              <button className="quiet-danger-button desktop-thread-block" type="button" onClick={() => void blockAccount(selectedConversation.peer)} disabled={blockActionId !== null}>
                {blockActionId === selectedConversation.peer.id ? 'Blocking…' : 'Block account'}
              </button>
              <span className={`dm-sync-state${syncing ? ' is-syncing' : ''}`} role="status" aria-live="polite">
                {loadingMessages ? 'Loading' : syncing ? 'Refreshing' : lastUpdated ? `Updated ${timeLabel(lastUpdated)}` : 'Waiting'}
              </span>
            </header>
            {historyUnavailable ? <button className="text-button desktop-dm-load-older" type="button" onClick={() => setThreadReload((value) => value + 1)}>Try loading conversation again</button> : null}
            {olderCursor ? <button className="text-button desktop-dm-load-older" type="button" onClick={() => void loadOlder()} disabled={loadingOlder || syncing}>{loadingOlder ? 'Loading earlier…' : 'Load earlier messages'}</button> : null}
            <div className="desktop-dm-history" ref={messageListRef} role="log" aria-live="polite" aria-relevant="additions" aria-busy={loadingMessages} aria-label="Direct messages">
              {loadingMessages ? <p className="desktop-message-state">Loading conversation…</p> : null}
              {!loadingMessages && messages.length === 0 ? <p className="desktop-message-state">No messages yet. Say hello.</p> : null}
              {messages.map((entry) => (
                <article className={`desktop-dm-message${entry.sender.userId === selectedConversation.peer.id ? '' : ' is-mine'}`} key={entry.id}>
                  <div className="desktop-dm-message-meta">
                    <strong>{entry.sender.userId === selectedConversation.peer.id ? entry.sender.displayName : 'You'}</strong>
                    <time dateTime={entry.createdAt}>{timeLabel(entry.createdAt)}</time>
                  </div>
                  <p>{entry.content}</p>
                </article>
              ))}
            </div>
            {newMessages ? <button className="text-button desktop-dm-jump" type="button" onClick={() => {
              const element = messageListRef.current;
              if (element) element.scrollTop = element.scrollHeight;
              setNewMessages(false);
            }}>Jump to latest messages</button> : null}
            <form className="desktop-dm-compose" onSubmit={(event) => void sendMessage(event)}>
              <label className="sr-only" htmlFor="desktop-direct-message-draft">Message</label>
              <textarea id="desktop-direct-message-draft" value={draft} onChange={(event) => setDraft(Array.from(event.currentTarget.value).slice(0, 2_000).join(''))} maxLength={4_000} rows={3} placeholder={`Message @${selectedConversation.peer.username}`} disabled={sending} />
              <div className="desktop-dm-compose-footer">
                <span>{Array.from(draft).length}/2,000 · plain text</span>
                <button className="primary-button" type="submit" disabled={!isValidDraft || sending || loadingMessages}>{sending ? 'Sending…' : 'Send'}</button>
              </div>
            </form>
          </>
        ) : (
          <div className="desktop-message-empty desktop-message-prompt">
            <span className="message-empty-mark" aria-hidden="true">✉</span>
            <h2>Your conversations</h2>
            <p>Select a conversation or choose a friend to start a private chat.</p>
          </div>
        )}
        {threadFeedback ? <p className="desktop-dm-feedback" role="status" aria-live="polite">{threadFeedback}</p> : null}
      </section>
    </div>
  );
}

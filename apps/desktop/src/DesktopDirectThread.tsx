import type { FormEvent, RefObject } from 'react';

export type DirectMessagePerson = { id: string; username: string; displayName: string };

export type DirectMessageEntry = {
  id: string;
  conversationId: string;
  sequence: number;
  sender: { userId: string; username: string; displayName: string };
  content: string;
  createdAt: string;
};

type DirectConversation = { id: string; peer: DirectMessagePerson };

type DesktopDirectThreadProps = {
  conversation: DirectConversation | null;
  messages: DirectMessageEntry[];
  draft: string;
  feedback: string;
  loadingMessages: boolean;
  loadingOlder: boolean;
  historyUnavailable: boolean;
  olderCursor: string | null;
  newMessages: boolean;
  syncing: boolean;
  lastUpdated: string | null;
  sending: boolean;
  isValidDraft: boolean;
  blockActionId: string | null;
  messageListRef: RefObject<HTMLDivElement | null>;
  onRetryHistory(): void;
  onLoadOlder(): void;
  onJumpToLatest(): void;
  onDraftChange(value: string): void;
  onSend(event: FormEvent<HTMLFormElement>): void;
  onBlock(account: DirectMessagePerson): void;
};

export function formatDirectMessageTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Unknown time'
    : new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
}

export function DesktopDirectThread({
  conversation,
  messages,
  draft,
  feedback,
  loadingMessages,
  loadingOlder,
  historyUnavailable,
  olderCursor,
  newMessages,
  syncing,
  lastUpdated,
  sending,
  isValidDraft,
  blockActionId,
  messageListRef,
  onRetryHistory,
  onLoadOlder,
  onJumpToLatest,
  onDraftChange,
  onSend,
  onBlock,
}: DesktopDirectThreadProps) {
  return (
    <section className="desktop-direct-thread" aria-label={conversation ? `Conversation with ${conversation.peer.displayName}` : 'Direct message thread'}>
      {conversation ? (
        <>
          <header className="desktop-direct-thread-heading">
            <div><h2>{conversation.peer.displayName}</h2><p>@{conversation.peer.username} · Direct messages are available to mutual friends.</p></div>
            <button className="quiet-danger-button desktop-thread-block" type="button" onClick={() => onBlock(conversation.peer)} disabled={blockActionId !== null}>
              {blockActionId === conversation.peer.id ? 'Blocking…' : 'Block account'}
            </button>
            <span className={`dm-sync-state${syncing ? ' is-syncing' : ''}`} role="status" aria-live="polite">
              {loadingMessages ? 'Loading' : syncing ? 'Refreshing' : lastUpdated ? `Updated ${formatDirectMessageTime(lastUpdated)}` : 'Waiting'}
            </span>
          </header>
          {historyUnavailable ? <button className="text-button desktop-dm-load-older" type="button" onClick={onRetryHistory}>Try loading conversation again</button> : null}
          {olderCursor ? <button className="text-button desktop-dm-load-older" type="button" onClick={onLoadOlder} disabled={loadingOlder || syncing}>{loadingOlder ? 'Loading earlier…' : 'Load earlier messages'}</button> : null}
          <div className="desktop-dm-history" ref={messageListRef} role="log" aria-live="polite" aria-relevant="additions" aria-busy={loadingMessages} aria-label="Direct messages">
            {loadingMessages ? <p className="desktop-message-state">Loading conversation…</p> : null}
            {!loadingMessages && messages.length === 0 ? <p className="desktop-message-state">No messages yet. Say hello.</p> : null}
            {messages.map((entry) => (
              <article className={`desktop-dm-message${entry.sender.userId === conversation.peer.id ? '' : ' is-mine'}`} key={entry.id}>
                <div className="desktop-dm-message-meta">
                  <strong>{entry.sender.userId === conversation.peer.id ? entry.sender.displayName : 'You'}</strong>
                  <time dateTime={entry.createdAt}>{formatDirectMessageTime(entry.createdAt)}</time>
                </div>
                <p>{entry.content}</p>
              </article>
            ))}
          </div>
          {newMessages ? <button className="text-button desktop-dm-jump" type="button" onClick={onJumpToLatest}>Jump to latest messages</button> : null}
          <form className="desktop-dm-compose" onSubmit={onSend}>
            <label className="sr-only" htmlFor="desktop-direct-message-draft">Message</label>
            <textarea id="desktop-direct-message-draft" value={draft} onChange={(event) => onDraftChange(event.currentTarget.value)} maxLength={4_000} rows={3} placeholder={`Message @${conversation.peer.username}`} disabled={sending} />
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
      {feedback ? <p className="desktop-dm-feedback" role="status" aria-live="polite">{feedback}</p> : null}
    </section>
  );
}

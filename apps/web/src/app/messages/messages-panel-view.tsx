'use client';

import Link from 'next/link';
import type { ChangeEventHandler, FormEventHandler, RefObject } from 'react';
import type { DirectMessage, DirectMessageSummary } from '../../../../../packages/contracts/direct-messages';

type MessagesPanelViewProps = {
  conversations: DirectMessageSummary[];
  selectedId: string | null;
  selectedConversation: DirectMessageSummary | null;
  messages: DirectMessage[];
  draft: string;
  olderCursor: string | null;
  loadingMessages: boolean;
  loadingOlder: boolean;
  historyError: string;
  sending: boolean;
  blocking: boolean;
  feedback: string;
  loadError: string;
  conversationBusy: boolean;
  historyRef: RefObject<HTMLOListElement | null>;
  onRefreshConversations(): void;
  onSelectConversation(id: string): void;
  onBlockSelected(): void;
  onLoadOlder(): void;
  onDraftChange: ChangeEventHandler<HTMLTextAreaElement>;
  onSendMessage: FormEventHandler<HTMLFormElement>;
  onRetryHistory(): void;
};

function messageTime(value: string) {
  return new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}

function previewText(conversation: DirectMessageSummary) {
  return conversation.lastMessage?.content ?? 'No messages yet';
}

export function MessagesPanelView({
  conversations,
  selectedId,
  selectedConversation,
  messages,
  draft,
  olderCursor,
  loadingMessages,
  loadingOlder,
  historyError,
  sending,
  blocking,
  feedback,
  loadError,
  conversationBusy,
  historyRef,
  onRefreshConversations,
  onSelectConversation,
  onBlockSelected,
  onLoadOlder,
  onDraftChange,
  onSendMessage,
  onRetryHistory,
}: MessagesPanelViewProps) {
  return (
    <div className="direct-messages-panel">
      <aside className="direct-message-conversations" aria-label="Conversations">
        <div className="direct-message-heading">
          <h2>Conversations</h2>
          <button className="text-action" type="button" onClick={onRefreshConversations} disabled={conversationBusy}>Refresh</button>
        </div>
        {conversations.length ? (
          <ul className="direct-message-list">
            {conversations.map((conversation) => (
              <li key={conversation.id}>
                <button
                  className={`direct-message-conversation${selectedId === conversation.id ? ' is-selected' : ''}`}
                  type="button"
                  aria-current={selectedId === conversation.id ? 'true' : undefined}
                  onClick={() => onSelectConversation(conversation.id)}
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
              <button className="friend-row-action" type="button" onClick={onBlockSelected} disabled={blocking || sending} aria-label={`Block @${selectedConversation.peer.username}`}>
                {blocking ? 'Blocking…' : 'Block'}
              </button>
            </header>
            {olderCursor ? (
              <button className="text-action direct-message-older" type="button" onClick={onLoadOlder} disabled={loadingOlder}>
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
                <button className="text-action" type="button" onClick={onRetryHistory}>Try again</button>
              </div>
            ) : null}
            <form className="direct-message-compose" onSubmit={onSendMessage}>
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

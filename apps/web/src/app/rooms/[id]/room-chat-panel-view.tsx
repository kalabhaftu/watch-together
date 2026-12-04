'use client';

import Link from 'next/link';
import { useRef, type ChangeEvent, type FormEvent, type RefObject } from 'react';
import type { ChatMessage } from './room-chat-contracts';
import type { RoomMessageReaction, RoomReactionEmoji } from '../../../../../../packages/contracts/room-reactions';
import { RoomMessageReactions } from './room-message-reactions';
import { RoomPendingMessages } from '../room-pending-messages';
import type { RoomMessageOutboxItem } from '../room-message-outbox';
import { MAX_ROOM_MESSAGE_LENGTH, type RoomTypingEvent } from '../../../../../../packages/contracts/room-messages';
import { RoomTypingIndicator } from './room-typing-indicator';
import { RoomMessageActions } from './room-message-actions';
import type { useRoomMessageActions } from './use-room-message-actions';
import type { useRoomMessageSearch } from './use-room-message-search';
import { RoomMessageSearchPanel } from './room-message-search-panel';
import { RoomMessageReplyButton, RoomMessageReplyComposer, RoomMessageReplyContext } from './room-message-reply';
import { RoomMessagePinButton, RoomMessagePinsPanel } from './room-message-pins';
import type { useRoomMessagePins } from './use-room-message-pins';
import { ProfileAvatar } from '../../profile-photos/profile-avatar';

type ChatStreamState = 'connecting' | 'live' | 'reconnecting' | 'fallback' | 'paused';

type ChatPanelViewProps = {
  roomId: string;
  search: ReturnType<typeof useRoomMessageSearch>;
  pinsState: ReturnType<typeof useRoomMessagePins>;
  isOwner: boolean;
  messages: ChatMessage[];
  messageActions: ReturnType<typeof useRoomMessageActions>;
  reactionsByMessage: Readonly<Record<string, readonly RoomMessageReaction[]>>;
  pendingReactions: Readonly<Record<string, boolean>>;
  reactionError: string;
  reactionsDisabled: boolean;
  draft: string;
  replyTarget: ChatMessage | null;
  olderCursor: string | null;
  loading: boolean;
  loadingOlder: boolean;
  sending: boolean;
  unreadCount: number;
  message: string;
  signedOut: boolean;
  accessRevoked: boolean;
  connected: boolean;
  streamState: ChatStreamState;
  typingUsers: readonly RoomTypingEvent[];
  scrollRef: RefObject<HTMLDivElement | null>;
  pendingMessages: readonly RoomMessageOutboxItem[];
  pendingMessageIds: ReadonlySet<string>;
  onLoadOlder(): void | Promise<void>;
  onScroll(): void;
  onJumpToLatest(): void;
  onDraftChange(event: ChangeEvent<HTMLTextAreaElement>): void;
  onStartReply(message: ChatMessage): void;
  onCancelReply(): void;
  onDraftBlur(): void;
  onSendMessage(event: FormEvent<HTMLFormElement>): void | Promise<void>;
  onRetryPending(clientMessageId: string): void | Promise<void>;
  onRemovePending(clientMessageId: string): void | Promise<void>;
  onRetry(): void | Promise<void>;
  onToggleReaction(messageId: string, emoji: RoomReactionEmoji): void | Promise<void>;
};

function messageTime(value: string) {
  return new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}

function connectionLabel(loading: boolean, connected: boolean, streamState: ChatStreamState) {
  if (loading || streamState === 'connecting') return 'Connecting';
  if (!connected) return 'Offline';
  if (streamState === 'live') return 'Live updates';
  if (streamState === 'paused') return 'Paused';
  if (streamState === 'fallback') return 'Checking every minute';
  return 'Reconnecting';
}

export function ChatPanelView({
  roomId,
  search,
  pinsState,
  isOwner,
  messages,
  messageActions,
  reactionsByMessage,
  pendingReactions,
  reactionError,
  reactionsDisabled,
  draft,
  replyTarget,
  olderCursor,
  loading,
  loadingOlder,
  sending,
  unreadCount,
  message,
  signedOut,
  accessRevoked,
  connected,
  streamState,
  typingUsers,
  scrollRef,
  pendingMessages,
  pendingMessageIds,
  onLoadOlder,
  onScroll,
  onJumpToLatest,
  onDraftChange,
  onStartReply,
  onCancelReply,
  onDraftBlur,
  onSendMessage,
  onRetryPending,
  onRemovePending,
  onRetry,
  onToggleReaction,
}: ChatPanelViewProps) {
  const draftRef = useRef<HTMLTextAreaElement>(null);

  return (
    <section className="room-chat" aria-labelledby="chat-title">
      <div className="room-section-heading">
        <div>
          <h3 id="chat-title">Room chat</h3>
          <p>Private to room members. New messages arrive live, with a quiet history check each minute to catch missed events.</p>
        </div>
        <span className={'chat-connection' + (connected && streamState === 'live' ? ' chat-connected' : '')} role="status">
          <span className="badge-dot" aria-hidden="true" />
          {connectionLabel(loading, connected, streamState)}
        </span>
      </div>

      {!signedOut && !accessRevoked ? <RoomMessagePinsPanel pins={pinsState.pins} isOwner={isOwner} state={pinsState} /> : null}
      <RoomMessageSearchPanel search={search} />

      <div className="chat-history" ref={scrollRef} onScroll={onScroll} role="region" aria-label="Room messages">
        {olderCursor ? (
          <button className="button-secondary chat-older-button" type="button" onClick={() => void onLoadOlder()} disabled={loadingOlder}>
            {loadingOlder ? 'Loading…' : 'Load earlier messages'}
          </button>
        ) : null}
        {loading ? <p className="room-empty">Loading chat…</p> : null}
        {!loading && messages.length === 0 ? <p className="room-empty">No messages yet. Start the conversation.</p> : null}
        {reactionError ? <p className="form-message" role="status">{reactionError}</p> : null}
        <ol className="chat-message-list">
          {messages.map((item) => (
            <li className="chat-message" key={item.id}>
              <ProfileAvatar userId={item.sender.userId} initials={Array.from(item.sender.displayName.trim())[0]?.toUpperCase() ?? 'W'} className="chat-avatar" />
              <div className="chat-message-body">
                <RoomMessageReplyContext preview={item.replyTo} />
                <div className="chat-message-heading">
                  <strong>{item.sender.displayName}</strong>
                  <span>@{item.sender.username}</span>
                  <time dateTime={item.createdAt}>{messageTime(item.createdAt)}</time>
                </div>
                {item.deletedAt ? (
                  <p className="chat-message-deleted">Message deleted</p>
                ) : messageActions.editingMessageId === item.id ? null : (
                  <p>{item.content}</p>
                )}
                {item.editedAt && !item.deletedAt ? <span className="chat-message-edited">Edited</span> : null}
                {!item.deletedAt ? (
                  <RoomMessageReplyButton
                    message={item}
                    onReply={(target) => {
                      onStartReply(target);
                      draftRef.current?.focus();
                    }}
                    disabled={signedOut || accessRevoked}
                  />
                ) : null}
                <RoomMessagePinButton message={item} isOwner={isOwner} state={pinsState} />
                {!item.deletedAt ? <RoomMessageActions message={item} actions={messageActions} /> : null}
                {!item.deletedAt ? (
                  <RoomMessageReactions
                    messageId={item.id}
                    reactions={reactionsByMessage[item.id] ?? []}
                    pendingReactions={pendingReactions}
                    disabled={reactionsDisabled}
                    onToggle={(emoji) => onToggleReaction(item.id, emoji)}
                  />
                ) : null}
              </div>
            </li>
          ))}
        </ol>
        {unreadCount > 0 ? (
          <button className="chat-new-messages" type="button" onClick={onJumpToLatest}>
            {unreadCount} new {unreadCount === 1 ? 'message' : 'messages'} · Jump to latest
          </button>
        ) : null}
      </div>

      {message ? (
        <p className="form-message" role="status">
          {message}
          {signedOut ? <> <Link href={'/login?next=' + encodeURIComponent('/rooms/' + roomId)}>Sign in</Link></> : null}
          {accessRevoked ? <> <Link href="/rooms">Back to rooms</Link></> : null}
          {!connected && !signedOut && !accessRevoked ? <> <button className="text-button" type="button" onClick={() => void onRetry()}>Retry</button></> : null}
        </p>
      ) : null}

      <RoomPendingMessages items={pendingMessages} sendingIds={pendingMessageIds} onRetry={onRetryPending} onRemove={onRemovePending} />

      <RoomTypingIndicator users={typingUsers} />

      <form className="chat-compose" onSubmit={onSendMessage}>
        <RoomMessageReplyComposer target={replyTarget} onCancel={onCancelReply} />
        <label className="visually-hidden" htmlFor="roomChatDraft">Write a message</label>
        <textarea
          ref={draftRef}
          id="roomChatDraft"
          value={draft}
          onChange={onDraftChange}
          onBlur={onDraftBlur}
          placeholder="Message the room…"
          rows={2}
          maxLength={4_000}
          disabled={sending || signedOut || accessRevoked}
        />
        <p className="chat-mention-hint">Use @username to mention a room member.</p>
        <div className="chat-compose-footer">
          <span className="field-hint">{Array.from(draft).length} / {MAX_ROOM_MESSAGE_LENGTH.toLocaleString()}</span>
          <button className="button-primary" type="submit" disabled={!draft.trim() || sending || signedOut || accessRevoked}>
            {sending ? 'Sending…' : 'Send'}
          </button>
        </div>
      </form>
    </section>
  );
}

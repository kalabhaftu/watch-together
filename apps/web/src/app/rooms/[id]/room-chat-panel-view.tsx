'use client';

import Link from 'next/link';
import { useCallback, useRef, type ChangeEvent, type FormEvent, type RefObject } from 'react';
import type { ChatMessage } from './room-chat-contracts';
import type { RoomMessageReaction, RoomReactionEmoji } from '../../../../../../packages/contracts/room-reactions';
import { RoomPendingMessages } from '../room-pending-messages';
import type { RoomMessageOutboxItem } from '../room-message-outbox';
import { MAX_ROOM_MESSAGE_LENGTH, type RoomTypingEvent } from '../../../../../../packages/contracts/room-messages';
import { RoomTypingIndicator } from './room-typing-indicator';
import type { useRoomMessageActions } from './use-room-message-actions';
import type { useRoomMessageSearch } from './use-room-message-search';
import { RoomMessageSearchPanel } from './room-message-search-panel';
import { RoomMessageReplyComposer } from './room-message-reply';
import { RoomMessagePinsPanel } from './room-message-pins';
import type { useRoomMessagePins } from './use-room-message-pins';
import { RoomChatMessageItem } from './room-chat-message-item';
import { VirtualizedMessageList } from '../../virtualized-message-list';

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
  const messageListRef = useRef<HTMLOListElement>(null);
  const handleReply = useCallback((target: ChatMessage) => {
    onStartReply(target);
    draftRef.current?.focus();
  }, [onStartReply]);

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

      {loading ? <p className="room-empty" role="status">Loading chat…</p> : null}
      {!loading && messages.length === 0 ? <p className="room-empty">No messages yet. Start the conversation.</p> : null}
      {olderCursor ? (
        <button className="button-secondary chat-older-button" type="button" onClick={() => void onLoadOlder()} disabled={loadingOlder}>
          {loadingOlder ? 'Loading…' : 'Load earlier messages'}
        </button>
      ) : null}
      {reactionError ? <p className="form-message" role="status">{reactionError}</p> : null}
      <div className="chat-history" ref={scrollRef} onScroll={onScroll} role="region" aria-label="Room messages">
        <VirtualizedMessageList
          items={messages}
          scrollElementRef={scrollRef}
          listRef={messageListRef}
          className="chat-message-list"
          estimatedRowHeight={88}
          scrollMargin={10}
          getItemKey={(item) => item.id}
          getItemClassName={() => 'chat-message'}
          ariaLabel="Room chat history"
          renderItem={(item) => (
            <RoomChatMessageItem
              message={item}
              isOwner={isOwner}
              signedOut={signedOut}
              accessRevoked={accessRevoked}
              actions={messageActions}
              pins={pinsState}
              reactions={reactionsByMessage[item.id] ?? []}
              pendingReactions={pendingReactions}
              reactionsDisabled={reactionsDisabled}
              onToggleReaction={onToggleReaction}
              onReply={handleReply}
            />
          )}
        />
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

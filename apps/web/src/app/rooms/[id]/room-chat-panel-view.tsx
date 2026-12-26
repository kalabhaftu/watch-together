'use client';

import { HugeiconsIcon } from '@hugeicons/react';
import { Search01Icon, PinIcon, VolumeHighIcon, VolumeMuteIcon } from '@hugeicons/core-free-icons';
import Link from 'next/link';
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ChangeEventHandler,
  type FormEvent,
  type RefObject,
} from 'react';
import type { ChatMessage } from './room-chat-contracts';
import type { RoomMessageReaction, RoomReactionEmoji } from '../../../../../../packages/contracts/room-reactions';
import { RoomPendingMessages } from '../room-pending-messages';
import type { RoomMessageOutboxItem } from '../room-message-outbox';
import type { RoomTypingEvent } from '../../../../../../packages/contracts/room-messages';
import { RoomTypingIndicator } from './room-typing-indicator';
import type { useRoomMessageActions } from './use-room-message-actions';
import type { useRoomMessageSearch } from './use-room-message-search';
import { RoomMessageSearchPanel } from './room-message-search-panel';
import { RoomMessagePinsPanel } from './room-message-pins';
import type { useRoomMessagePins } from './use-room-message-pins';
import { RoomChatMessageItem } from './room-chat-message-item';
import { VirtualizedMessageList } from '../../virtualized-message-list';
import type { RoomChatAttachmentDraft } from './room-chat-attachment-types';
import { RoomMessageComposer } from './room-message-composer';
import { mergeRoomChatTimeline, roomChatTimelineKey, type RoomChatTimelineItem } from './room-chat-timeline';
import { RoomPlaybackActivityItem } from './room-playback-activity-item';
import type { useRoomPlaybackActivity } from './use-room-playback-activity';

type ChatStreamState = 'connecting' | 'live' | 'reconnecting' | 'fallback' | 'paused';

type ChatPanelViewProps = {
  sound: { enabled: boolean; changeEnabled(value: boolean): void };
  roomId: string;
  search: ReturnType<typeof useRoomMessageSearch>;
  pinsState: ReturnType<typeof useRoomMessagePins>;
  currentAccountId: string | null;
  isOwner: boolean;
  canSend: boolean;
  permissionsLoaded: boolean;
  permissionsUnavailable: boolean;
  onRetryPermissions(): void;
  messages: ChatMessage[];
  messageActions: ReturnType<typeof useRoomMessageActions>;
  reactionsByMessage: Readonly<Record<string, readonly RoomMessageReaction[]>>;
  pendingReactions: Readonly<Record<string, boolean>>;
  reactionError: string;
  reactionsDisabled: boolean;
  draft: string;
  playbackTimes: ReadonlyMap<string, number | null>;
  activity: ReturnType<typeof useRoomPlaybackActivity>;
  chatHistoryExhausted: boolean;
  playbackAvailable: boolean;
  includePlaybackTime: boolean;
  onIncludePlaybackTimeChange(value: boolean): void;
  replyTarget: ChatMessage | null;
  olderCursor: string | null;
  loading: boolean;
  loadingOlder: boolean;
  sending: boolean;
  attachmentDrafts: readonly RoomChatAttachmentDraft[];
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
  onDraftChange(value: string): void;
  onStartReply(message: ChatMessage): void;
  onCancelReply(): void;
  onDraftBlur(): void;
  onSendMessage(event: FormEvent<HTMLFormElement>): void | Promise<void>;
  onAttachmentFilesSelected: ChangeEventHandler<HTMLInputElement>;
  onRemoveAttachment(key: string): void;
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
  sound,
  roomId,
  search,
  pinsState,
  currentAccountId,
  isOwner,
  canSend,
  permissionsLoaded,
  permissionsUnavailable,
  onRetryPermissions,
  messages,
  messageActions,
  reactionsByMessage,
  pendingReactions,
  reactionError,
  reactionsDisabled,
  draft,
  playbackTimes,
  activity,
  chatHistoryExhausted,
  playbackAvailable,
  includePlaybackTime,
  onIncludePlaybackTimeChange,
  replyTarget,
  olderCursor,
  loading,
  loadingOlder,
  sending,
  attachmentDrafts,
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
  onAttachmentFilesSelected,
  onRemoveAttachment,
  onRetryPending,
  onRemovePending,
  onRetry,
  onToggleReaction,
}: ChatPanelViewProps) {
  const [tool, setTool] = useState<'pins' | 'search' | null>(null);
  const status = connectionLabel(loading, connected, streamState);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const messageListRef = useRef<HTMLOListElement>(null);
  const timeline = useMemo(() => mergeRoomChatTimeline(messages, activity.events, chatHistoryExhausted),
    [messages, activity.events, chatHistoryExhausted]);
  const handleReply = useCallback(
    (target: ChatMessage) => {
      onStartReply(target);
      draftRef.current?.focus();
    },
    [onStartReply],
  );

  return (
    <section className="room-chat" aria-labelledby="chat-title">
      <div className="chat-bar">
        <h3 id="chat-title">Chat</h3>
        {!signedOut && !accessRevoked && (
          <span className={connected && streamState === 'live' ? 'visually-hidden' : 'chat-connection'} role="status">
            {status}
          </span>
        )}
        <div className="chat-buttons">
          <button type="button" title={sound.enabled ? 'Mute background chat sounds' : 'Enable background chat sounds'}
            aria-label="Background chat sounds" aria-pressed={sound.enabled}
            onClick={() => sound.changeEnabled(!sound.enabled)}>
            <HugeiconsIcon icon={sound.enabled ? VolumeHighIcon : VolumeMuteIcon} size={18} aria-hidden />
          </button>
          {!signedOut && !accessRevoked && (
            <button
              type="button"
              title="Pinned messages"
              aria-label={`Pinned messages, ${pinsState.pins.length}`}
              aria-expanded={tool === 'pins'}
              onClick={() => setTool(tool === 'pins' ? null : 'pins')}
            >
              <HugeiconsIcon icon={PinIcon} size={18} aria-hidden />
              {pinsState.pins.length > 0 && <span>{pinsState.pins.length}</span>}
            </button>
          )}
          {!signedOut && !accessRevoked && (
            <button
              type="button"
              title="Search messages"
              aria-label="Search messages"
              aria-expanded={tool === 'search'}
              onClick={() => setTool(tool === 'search' ? null : 'search')}
            >
              <HugeiconsIcon icon={Search01Icon} size={18} aria-hidden />
            </button>
          )}
        </div>
      </div>
      {tool === 'pins' && !signedOut && !accessRevoked && (
        <div className="chat-drawer">
          <RoomMessagePinsPanel pins={pinsState.pins} isOwner={isOwner} state={pinsState} />
        </div>
      )}
      {tool === 'search' && !signedOut && !accessRevoked && (
        <div className="chat-drawer">
          <RoomMessageSearchPanel search={search} />
        </div>
      )}
      {loading ? (
        <p className="room-empty" role="status">
          Loading chat…
        </p>
      ) : null}
      {olderCursor ? (
        <button
          className="button-secondary chat-older-button"
          type="button"
          onClick={() => void onLoadOlder()}
          disabled={loadingOlder}
        >
          {loadingOlder ? 'Loading…' : 'Earlier messages'}
        </button>
      ) : null}
      {!signedOut && !accessRevoked && activity.hasEarlier ? (
        <button className="button-secondary chat-older-button" type="button"
          onClick={activity.loadEarlier} disabled={activity.loadingOlder}>
          {activity.loadingOlder ? 'Loading activity…' : 'Load earlier playback activity'}
        </button>
      ) : null}
      {!signedOut && !accessRevoked && activity.unavailable ? (
        <p className="field-hint" role="status">Playback activity could not be loaded.{' '}
          <button className="text-button" type="button" onClick={activity.retry}>Retry</button>
        </p>
      ) : null}
      {!signedOut && !accessRevoked && activity.capped ? (
        <p className="field-hint">Showing up to 1,000 recent playback activity events.</p>
      ) : null}
      {reactionError ? (
        <p className="form-message" role="status">
          {reactionError}
        </p>
      ) : null}
      <div className="chat-history" ref={scrollRef} onScroll={onScroll} role="region" aria-label="Room messages">
        {!loading && connected && !signedOut && !accessRevoked && messages.length === 0 ? (
          <p className="chat-empty">No messages yet</p>
        ) : null}
        <VirtualizedMessageList
          items={timeline}
          scrollElementRef={scrollRef}
          listRef={messageListRef}
          className="chat-message-list"
          estimatedRowHeight={88}
          scrollMargin={0}
          getItemKey={roomChatTimelineKey}
          getItemClassName={(item: RoomChatTimelineItem) => item.kind === 'activity' ? 'chat-activity' : 'chat-message'}
          ariaLabel="Room chat history"
          renderItem={(entry) => entry.kind === 'activity' ? <RoomPlaybackActivityItem event={entry.event} /> : (
            <RoomChatMessageItem
              message={entry.message}
              playbackTimeMs={playbackTimes.get(entry.message.id.toLowerCase()) ?? null}
              currentAccountId={currentAccountId}
              isOwner={isOwner}
              canReply={canSend}
              signedOut={signedOut}
              accessRevoked={accessRevoked}
              actions={messageActions}
              pins={pinsState}
              reactions={reactionsByMessage[entry.message.id] ?? []}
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

      {message && (
        <p className="form-message" role="status" aria-live="polite">
          {message}
          {signedOut ? (
            <>
              {' '}
              <Link href={'/login?next=' + encodeURIComponent('/rooms/' + roomId)}>Sign in</Link>
            </>
          ) : null}
          {accessRevoked ? (
            <>
              {' '}
              <Link href="/rooms">Back to rooms</Link>
            </>
          ) : null}
          {!connected && !signedOut && !accessRevoked ? (
            <>
              {' '}
              <button className="text-button" type="button" onClick={() => void onRetry()}>
                Retry
              </button>
            </>
          ) : null}
        </p>
      )}

      <RoomPendingMessages
        items={pendingMessages}
        sendingIds={pendingMessageIds}
        canRetry={canSend && !signedOut && !accessRevoked}
        onRetry={onRetryPending}
        onRemove={onRemovePending}
      />

      <RoomTypingIndicator users={typingUsers} />

      <RoomMessageComposer
        draft={draft}
        playbackAvailable={playbackAvailable}
        includePlaybackTime={includePlaybackTime}
        onIncludePlaybackTimeChange={onIncludePlaybackTimeChange}
        replyTarget={replyTarget}
        attachments={attachmentDrafts}
        sending={sending}
        signedOut={signedOut}
        accessRevoked={accessRevoked}
        canSend={canSend}
        permissionsLoaded={permissionsLoaded}
        permissionsUnavailable={permissionsUnavailable}
        onRetryPermissions={onRetryPermissions}
        draftRef={draftRef}
        onDraftChange={onDraftChange}
        onDraftBlur={onDraftBlur}
        onSubmit={onSendMessage}
        onCancelReply={onCancelReply}
        onAttachmentFilesSelected={onAttachmentFilesSelected}
        onRemoveAttachment={onRemoveAttachment}
      />
    </section>
  );
}

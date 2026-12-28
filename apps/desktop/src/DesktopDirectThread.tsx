import { useRef, type FormEvent, type RefObject } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Message01Icon, SentIcon } from '@hugeicons/core-free-icons';
import type { DirectMessage, DirectMessagePeer, DirectMessageSummary, DirectMessageTypingEvent } from '../../../packages/contracts/direct-messages';
import { formatDirectMessageTime } from './desktop-direct-message-utils';
import { DesktopDirectMessagePendingList } from './DesktopDirectMessagePendingList';
import type { DesktopDirectMessageOutboxItem } from './desktop-direct-message-outbox';
import { DesktopDirectMessageItem } from './DesktopDirectMessageItem';
import type { useDesktopDirectMessageMutations } from './useDesktopDirectMessageMutations';
import { DesktopDirectMessageSearch } from './DesktopDirectMessageSearch';
import type { useDesktopDirectMessageSearch } from './useDesktopDirectMessageSearch';
import { DesktopDirectMessageReplyContext } from './DesktopDirectMessageReplyPreview';
import { DesktopProfileAvatar } from './DesktopProfileAvatar';
import { DesktopMessageAttachmentPicker } from './DesktopMessageAttachmentPicker';
import type { useDesktopMessageAttachments } from './useDesktopMessageAttachments';
import type { useDesktopDirectMessageReactions } from './useDesktopDirectMessageReactions';
import { DesktopMessageEmojiPicker } from './DesktopMessageEmojiPicker';
import { MAX_DIRECT_MESSAGE_LENGTH } from '../../../packages/contracts/direct-messages';
import { useDesktopDirectCallActions } from './DesktopDirectCallsProvider';
import type { useDesktopDirectMessagePins } from './useDesktopDirectMessagePins';
import { DesktopDirectMessagePins } from './DesktopDirectMessagePins';

type DirectConversation = Pick<DirectMessageSummary, 'id' | 'peer'>;

type DesktopDirectThreadProps = {
  conversation: DirectConversation | null;
  accountId: string;
  messages: DirectMessage[];
  peerReadSequence: number | null;
  mutations: ReturnType<typeof useDesktopDirectMessageMutations>;
  reactions: ReturnType<typeof useDesktopDirectMessageReactions>;
  pins: ReturnType<typeof useDesktopDirectMessagePins>;
  search: ReturnType<typeof useDesktopDirectMessageSearch>;
  pendingMessages: readonly DesktopDirectMessageOutboxItem[];
  sendingMessageIds: ReadonlySet<string>;
  outboxMessage: string;
  draft: string;
  attachments: ReturnType<typeof useDesktopMessageAttachments>;
  replyTarget: DirectMessage | null;
  replyUnavailable: boolean;
  replyUnavailableMessage: string;
  feedback: string;
  typingUser: DirectMessageTypingEvent | null;
  loadingMessages: boolean;
  loadingOlder: boolean;
  historyUnavailable: boolean;
  olderCursor: string | null;
  newMessages: boolean;
  syncing: boolean;
  lastUpdated: string | null;
  sending: boolean;
  blockActionId: string | null;
  messageListRef: RefObject<HTMLDivElement | null>;
  onRetryHistory(): void;
  onLoadOlder(): void;
  onJumpToLatest(): void;
  onDraftChange(value: string): void;
  onReplyTo(message: DirectMessage): void;
  onClearReply(): void;
  onDraftBlur(): void;
  onSend(event: FormEvent<HTMLFormElement>): void;
  onRetryPending(clientMessageId: string): void;
  onRemovePending(clientMessageId: string): void;
  onBlock(account: Pick<DirectMessagePeer, 'id' | 'username' | 'displayName'>): void;
};

export function DesktopDirectThread({
  conversation,
  accountId,
  messages,
  peerReadSequence,
  mutations,
  reactions,
  pins,
  search,
  pendingMessages,
  sendingMessageIds,
  outboxMessage,
  draft,
  attachments,
  replyTarget,
  replyUnavailable,
  replyUnavailableMessage,
  feedback,
  typingUser,
  loadingMessages,
  loadingOlder,
  historyUnavailable,
  olderCursor,
  newMessages,
  syncing,
  lastUpdated,
  sending,
  blockActionId,
  messageListRef,
  onRetryHistory,
  onLoadOlder,
  onJumpToLatest,
  onDraftChange,
  onReplyTo,
  onClearReply,
  onDraftBlur,
  onSend,
  onRetryPending,
  onRemovePending,
  onBlock,
}: DesktopDirectThreadProps) {
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const calls = useDesktopDirectCallActions();
  return (
    <section className="desktop-direct-thread" aria-label={conversation ? `Conversation with ${conversation.peer.displayName}` : 'Direct message thread'}>
      {conversation ? (
        <>
          <header className="desktop-direct-thread-heading">
            <DesktopProfileAvatar
              viewerId={accountId}
              targetId={conversation.peer.id}
              initials={Array.from(conversation.peer.displayName.trim())[0]?.toUpperCase() ?? 'W'}
            />
            <div>
              <h2>{conversation.peer.isDeleted ? 'Deleted account' : conversation.peer.displayName}</h2>
              {conversation.peer.isDeleted
                ? <p>This account was deleted. This conversation is read-only.</p>
                : <p>@{conversation.peer.username}</p>}
            </div>
            {!conversation.peer.isDeleted && calls && <div className="desktop-direct-call-actions">
              <button className="secondary-button" type="button" onClick={() => void calls.start(conversation.id, 'audio')}>Audio call</button>
              <button className="secondary-button" type="button" onClick={() => void calls.start(conversation.id, 'video')}>Video call</button>
            </div>}
            {!conversation.peer.isDeleted ? (
              <button className="quiet-danger-button desktop-thread-block" type="button" onClick={() => onBlock(conversation.peer)} disabled={blockActionId !== null}>
                {blockActionId === conversation.peer.id ? 'Blocking…' : 'Block account'}
              </button>
            ) : null}
            <span className={`dm-sync-state${syncing ? ' is-syncing' : ''}`} role="status" aria-live="polite">
              {loadingMessages ? 'Loading' : syncing ? 'Refreshing' : lastUpdated ? `Updated ${formatDirectMessageTime(lastUpdated)}` : 'Waiting'}
            </span>
            <DesktopDirectMessageSearch search={search} peerId={conversation.peer.id} accountId={accountId} />
            {!conversation.peer.isDeleted && <DesktopDirectMessagePins pins={pins} />}
          </header>
          {historyUnavailable ? <button className="text-button desktop-dm-load-older" type="button" onClick={onRetryHistory}>Try loading conversation again</button> : null}
          {olderCursor ? <button className="text-button desktop-dm-load-older" type="button" onClick={onLoadOlder} disabled={loadingOlder || syncing}>{loadingOlder ? 'Loading earlier…' : 'Load earlier messages'}</button> : null}
          <div className="desktop-dm-history" ref={messageListRef} role="log" aria-live="polite" aria-relevant="additions" aria-busy={loadingMessages} aria-label="Direct messages">
            {loadingMessages ? <p className="desktop-message-state">Loading conversation…</p> : null}
            {!loadingMessages && messages.length === 0 ? <p className="desktop-message-state">No messages yet. Say hello.</p> : null}
            {messages.map((entry) => (
              <DesktopDirectMessageItem
                key={entry.id}
                accountId={accountId}
                peerId={conversation.peer.id}
                message={entry}
                peerReadSequence={peerReadSequence}
                readOnly={conversation.peer.isDeleted}
                mutations={mutations}
                reactions={reactions}
                pins={pins}
                onReplyTo={onReplyTo}
              />
            ))}
          </div>
          {reactions.error ? <p className="desktop-dm-feedback" role="status">{reactions.error}</p> : null}
          <DesktopDirectMessagePendingList
            items={pendingMessages}
            sendingIds={sendingMessageIds}
            storageMessage={outboxMessage}
            readOnly={conversation.peer.isDeleted}
            onRetry={onRetryPending}
            onRemove={onRemovePending}
          />
          {newMessages ? <button className="text-button desktop-dm-jump" type="button" onClick={onJumpToLatest}>Jump to latest messages</button> : null}
          {typingUser && !conversation.peer.isDeleted ? <p className="desktop-dm-typing" role="status" aria-live="polite">{typingUser.displayName} is typing…</p> : null}
          <form className="desktop-dm-compose" onSubmit={onSend}>
            {replyUnavailable ? (
              <div className="desktop-dm-reply-context" role="status" aria-live="polite">
                <strong>{replyUnavailableMessage}</strong>
                <button className="text-button" type="button" onClick={onClearReply}>Cancel reply</button>
              </div>
            ) : replyTarget ? <DesktopDirectMessageReplyContext message={replyTarget} onClear={onClearReply} /> : null}
            <label className="sr-only" htmlFor="desktop-direct-message-draft">Message</label>
            <textarea ref={draftRef} id="desktop-direct-message-draft" value={draft} onChange={(event) => onDraftChange(event.currentTarget.value)} onBlur={onDraftBlur} maxLength={4_000} rows={3} placeholder={conversation.peer.isDeleted ? 'This conversation is read-only' : `Message @${conversation.peer.username}`} disabled={sending || conversation.peer.isDeleted} />
            <DesktopMessageEmojiPicker draft={draft} draftRef={draftRef}
              maxCodePoints={MAX_DIRECT_MESSAGE_LENGTH}
              disabled={sending || loadingMessages || conversation.peer.isDeleted} onDraftChange={onDraftChange} />
            <DesktopMessageAttachmentPicker
              inputId={`desktop-dm-attachments-${conversation.id}`}
              items={attachments.items}
              disabled={sending || conversation.peer.isDeleted}
              uploading={attachments.uploading}
              status={attachments.status}
              onFilesSelected={attachments.onFilesSelected}
              onRemove={attachments.remove}
              compact
            />
            <div className="desktop-dm-compose-footer">
              <span>{Array.from(draft).length}/2,000 · {attachments.items.length}/5 files</span>
              <button className="primary-button desktop-dm-send" type="submit" aria-label="Send message" title="Send message" disabled={sending || loadingMessages || conversation.peer.isDeleted}>{sending ? attachments.uploading ? 'Uploading…' : 'Queueing…' : <HugeiconsIcon icon={SentIcon} size={20} aria-hidden />}</button>
            </div>
          </form>
        </>
      ) : (
        <div className="desktop-message-empty desktop-message-prompt">
          <span className="message-empty-mark" aria-hidden="true"><HugeiconsIcon icon={Message01Icon} size={24} /></span>
          <h2>Your conversations</h2>
          <p>Select a conversation or choose a friend to start a private chat.</p>
        </div>
      )}
      {feedback ? <p className="desktop-dm-feedback" role="status" aria-live="polite">{feedback}</p> : null}
    </section>
  );
}

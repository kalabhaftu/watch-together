import type { FormEvent } from 'react';
import { DesktopBlockedAccounts } from './DesktopBlockedAccounts';
import type { BlockedAccount } from './desktop-social-contracts';
import type { DirectMessageSummary } from '../../../packages/contracts/direct-messages';
import type { DirectMessageFriend } from './desktop-direct-message-contracts';
import { formatDirectMessageTime } from './desktop-direct-message-utils';
import { DesktopProfileAvatar } from './DesktopProfileAvatar';

type DesktopMessageSidebarProps = {
  accountId: string;
  friends: DirectMessageFriend[];
  conversations: DirectMessageSummary[];
  blocks: BlockedAccount[];
  selectedId: string | null;
  friendId: string;
  refreshing: boolean;
  starting: boolean;
  workspaceError: string;
  blockFeedback: string;
  blockActionId: string | null;
  onRefresh(): void;
  onStartConversation(event: FormEvent<HTMLFormElement>): void;
  onFriendChange(friendId: string): void;
  onBlockFriend(friend: DirectMessageFriend): void;
  onSelectConversation(conversationId: string): void;
  onUnblock(account: BlockedAccount): void;
};

export function DesktopMessageSidebar({
  accountId,
  friends,
  conversations,
  blocks,
  selectedId,
  friendId,
  refreshing,
  starting,
  workspaceError,
  blockFeedback,
  blockActionId,
  onRefresh,
  onStartConversation,
  onFriendChange,
  onBlockFriend,
  onSelectConversation,
  onUnblock,
}: DesktopMessageSidebarProps) {
  const selectedFriend = friends.find((friend) => friend.id === friendId) ?? null;

  return (
    <aside className="desktop-conversation-sidebar" aria-label="Direct messages">
      <div className="desktop-dm-heading">
        <div><p className="eyebrow">Private conversations</p><h2>Messages</h2></div>
        <button className="text-button" type="button" onClick={onRefresh} disabled={refreshing}>{refreshing ? 'Refreshing…' : 'Refresh'}</button>
      </div>
      <form className="desktop-dm-start-form" onSubmit={onStartConversation}>
        <label htmlFor="desktop-message-friend">Message a friend</label>
        <select id="desktop-message-friend" value={friendId} onChange={(event) => onFriendChange(event.currentTarget.value)} disabled={friends.length === 0 || starting}>
          <option value="">{friends.length ? 'Choose a friend' : 'No friends yet'}</option>
          {friends.map((friend) => <option value={friend.id} key={friend.id}>{friend.displayName} · @{friend.username}{friend.statusText ? ` · ${friend.statusText}` : ''}</option>)}
        </select>
        <button className="primary-button full-width" type="submit" disabled={!selectedFriend || starting}>
          {starting ? 'Opening…' : 'Open conversation'}
        </button>
        {selectedFriend ? (
          <button className="quiet-danger-button desktop-block-action" type="button" onClick={() => onBlockFriend(selectedFriend)} disabled={blockActionId !== null}>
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
          {conversations.map((conversation) => {
            const statusText = friends.find((friend) => friend.id === conversation.peer.id)?.statusText;
            return (
              <li key={conversation.id}>
                <button
                  className={`desktop-conversation-item${selectedId === conversation.id ? ' is-selected' : ''}`}
                  type="button"
                  aria-current={selectedId === conversation.id ? 'page' : undefined}
                  onClick={() => onSelectConversation(conversation.id)}
                >
                  {conversation.peer.isDeleted
                    ? <span className="avatar" aria-hidden="true">D</span>
                    : <DesktopProfileAvatar viewerId={accountId} targetId={conversation.peer.id} initials={conversation.peer.displayName.slice(0, 1).toUpperCase()} className="avatar" />}
                  <span className="desktop-conversation-copy">
                    <strong>{conversation.peer.isDeleted ? 'Deleted account' : conversation.peer.displayName}</strong>
                    {conversation.peer.isDeleted ? <span>Read-only conversation</span> : <span>@{conversation.peer.username}</span>}
                    {statusText ? <span className="desktop-conversation-status">{statusText}</span> : null}
                    <span className="desktop-conversation-preview">
                      {conversation.lastMessage?.deletedAt
                        ? 'Message deleted'
                      : conversation.lastMessage?.content || (conversation.lastMessage?.attachmentCount
                        ? `📎 ${conversation.lastMessage.attachmentCount} ${conversation.lastMessage.attachmentCount === 1 ? 'attachment' : 'attachments'}`
                        : conversation.lastMessage ? 'No message text' : 'No messages yet')}
                    </span>
                  </span>
                  {conversation.lastMessage ? <time dateTime={conversation.lastMessage.createdAt}>{formatDirectMessageTime(conversation.lastMessage.createdAt)}</time> : null}
                  {conversation.unreadCount > 0 ? (
                    <span className="desktop-conversation-unread" aria-label={`${conversation.unreadCount} unread ${conversation.unreadCount === 1 ? 'message' : 'messages'}`}>
                      {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="desktop-message-empty"><p>No conversations yet.</p><span>Choose a friend above to start one.</span></div>
      )}
      <DesktopBlockedAccounts
        viewerId={accountId}
        accounts={blocks}
        actionId={blockActionId}
        onUnblock={onUnblock}
      />
    </aside>
  );
}

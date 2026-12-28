'use client';
import { HugeiconsIcon } from '@hugeicons/react';
import { Refresh01Icon, MessageAdd01Icon } from '@hugeicons/core-free-icons';

import Link from 'next/link';
import type { DirectMessageSummary } from '../../../../../packages/contracts/direct-messages';
import { directMessagePreview, formatDirectMessageTime } from './direct-message-format';
import { ProfileAvatar } from '../profile-photos/profile-avatar';

const unreadCountPluralRules = new Intl.PluralRules();

function unreadMessageCount(count: number): string {
  return `${count} unread ${unreadCountPluralRules.select(count) === 'one' ? 'message' : 'messages'}`;
}

export function DirectMessageConversationList({
  conversations,
  selectedId,
  busy,
  onRefresh,
  onSelect,
}: {
  conversations: readonly DirectMessageSummary[];
  selectedId: string | null;
  busy: boolean;
  onRefresh(): void;
  onSelect(id: string): void;
}) {
  return (
    <aside className="direct-message-conversations" aria-label="Conversations">
      <div className="direct-message-heading">
        <h2>Conversations</h2>
        <div className="dm-list-tools">
          <button
            className="dm-icon"
            type="button"
            title="Refresh conversations"
            aria-label="Refresh conversations"
            onClick={onRefresh}
            disabled={busy}
          >
            <HugeiconsIcon icon={Refresh01Icon} size={18} aria-hidden />
          </button>
          {conversations.length > 0 && (
            <Link className="dm-icon" aria-label="Message a friend" title="Message a friend" href="/friends">
              <HugeiconsIcon icon={MessageAdd01Icon} size={20} aria-hidden />
            </Link>
          )}
        </div>
      </div>
      {conversations.length ? (
        <ul className="direct-message-list">
          {conversations.map((conversation) => (
            <li key={conversation.id}>
              <button
                className={`direct-message-conversation${selectedId === conversation.id ? ' is-selected' : ''}`}
                type="button"
                aria-current={selectedId === conversation.id ? 'true' : undefined}
                onClick={() => onSelect(conversation.id)}
              >
                {conversation.peer.isDeleted ? (
                  <span className="friend-avatar" aria-hidden="true">
                    D
                  </span>
                ) : (
                  <ProfileAvatar
                    userId={conversation.peer.id}
                    initials={Array.from(conversation.peer.displayName.trim())[0]?.toUpperCase() ?? 'W'}
                    className="friend-avatar"
                  />
                )}
                <span className="direct-message-conversation-copy">
                  <strong>{conversation.peer.isDeleted ? 'Deleted account' : conversation.peer.displayName}</strong>
                  {conversation.peer.isDeleted ? (
                    <span>Read-only conversation</span>
                  ) : (
                    <span>@{conversation.peer.username}</span>
                  )}
                  <span className="direct-message-preview">{directMessagePreview(conversation)}</span>
                </span>
                {conversation.unreadCount > 0 ? (
                  <>
                    <span className="direct-message-unread-count" aria-hidden="true">
                      {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
                    </span>
                    <span className="visually-hidden">
                      {unreadMessageCount(conversation.unreadCount)}
                    </span>
                  </>
                ) : null}
                {conversation.lastMessage ? (
                  <time dateTime={conversation.lastMessage.createdAt}>
                    {formatDirectMessageTime(conversation.lastMessage.createdAt)}
                  </time>
                ) : null}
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
  );
}

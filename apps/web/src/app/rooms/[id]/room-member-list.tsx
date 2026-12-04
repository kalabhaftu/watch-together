'use client';

import type { RoomMember } from '../../room-contracts';
import styles from './room-ban-management.module.css';
import { ProfileAvatar } from '../../profile-photos/profile-avatar';
import { useRoomMemberModeration } from './use-room-member-moderation';

type PresenceState = 'loading' | 'ready' | 'unavailable';

type RoomMemberListProps = {
  roomId: string;
  ownerId: string;
  members: RoomMember[];
  canRemoveMembers: boolean;
  canBanMembers: boolean;
  memberPresence: Record<string, 'online' | 'offline'>;
  memberStatusText: Record<string, string>;
  hiddenPresenceMembers: Set<string>;
  presenceState: PresenceState;
  onMemberRemoved: (memberId: string) => void;
  onMemberBanned: (memberId: string) => void;
};

export function RoomMemberList({
  roomId,
  ownerId,
  members,
  canRemoveMembers,
  canBanMembers,
  memberPresence,
  memberStatusText,
  hiddenPresenceMembers,
  presenceState,
  onMemberRemoved,
  onMemberBanned,
}: RoomMemberListProps) {
  const { pendingMemberId, feedback, remove, ban } = useRoomMemberModeration({
    roomId,
    enabled: canRemoveMembers || canBanMembers,
    onMemberRemoved,
    onMemberBanned,
  });

  return (
    <>
      <ul className="member-list">
        {members.map((member) => {
          const isOwner = member.userId.toLowerCase() === ownerId.toLowerCase() || member.role.toLowerCase() === 'owner';
          const canRemove = canRemoveMembers && !isOwner;
          const canBan = canBanMembers && !isOwner;
          const pending = pendingMemberId === member.userId;
          return (
            <li key={member.userId}>
              <ProfileAvatar userId={member.userId} initials={Array.from(member.displayName)[0]?.toUpperCase() ?? 'W'} className="member-avatar" />
              <span className="member-copy">
                <strong>{member.displayName}</strong>
                <span>@{member.username}</span>
                {memberStatusText[member.userId] ? <span className="custom-status-text">{memberStatusText[member.userId]}</span> : null}
              </span>
              <span className="member-role">{member.role}</span>
              <span className={`room-member-presence ${memberPresence[member.userId] === 'online' ? 'friend-presence-online' : memberPresence[member.userId] === 'offline' ? 'friend-presence-offline' : ''}`}>
                <span className="badge-dot" aria-hidden="true" />
                {hiddenPresenceMembers.has(member.userId) ? 'Hidden' : memberPresence[member.userId] === 'online' ? 'Here' : memberPresence[member.userId] === 'offline' ? 'Away' : presenceState === 'unavailable' ? 'Unknown' : 'Checking'}
              </span>
              {canRemove ? (
                <button
                  className="room-member-remove"
                  type="button"
                  onClick={() => void remove(member)}
                  disabled={pendingMemberId !== null}
                  aria-label={`Remove ${member.displayName} from room`}
                >
                  {pending && feedback === null ? 'Working…' : 'Remove'}
                </button>
              ) : null}
              {canBan ? (
                <button
                  className={styles.banButton}
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Ban ${member.displayName} from this room? They will be removed and cannot rejoin until you unban them.`)) {
                      void ban(member);
                    }
                  }}
                  disabled={pendingMemberId !== null}
                  aria-label={`Ban ${member.displayName} from room`}
                >
                  {pending && feedback === null ? 'Working…' : 'Ban'}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {feedback ? (
        <p className={`room-member-removal-message${feedback.kind === 'error' ? ' is-error' : ''}`} role={feedback.kind === 'error' ? 'alert' : 'status'} aria-live={feedback.kind === 'error' ? 'assertive' : 'polite'}>
          {feedback.message}
        </p>
      ) : null}
    </>
  );
}

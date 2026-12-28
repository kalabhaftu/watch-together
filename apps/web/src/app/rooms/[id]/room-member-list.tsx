'use client';
import { confirmAction } from '../../ui/confirm-action';

import { HugeiconsIcon } from '@hugeicons/react';
import { Call02Icon } from '@hugeicons/core-free-icons';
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
  callParticipantIds?: Set<string>;
  presenceState: PresenceState;
  liveRoomMemberIds?: Set<string>;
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
  callParticipantIds,
  presenceState,
  liveRoomMemberIds,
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
          const inRoom = liveRoomMemberIds?.has(member.userId.toLowerCase()) === true;
          const presenceHidden = hiddenPresenceMembers.has(member.userId.toLowerCase());
          const inCall = callParticipantIds?.has(member.userId.toLowerCase()) === true;
          return (
            <li key={member.userId}>
              <ProfileAvatar userId={member.userId} initials={Array.from(member.displayName)[0]?.toUpperCase() ?? 'W'} className="member-avatar" />
              <span className="member-copy">
                <strong>{member.displayName}</strong>
                <span>@{member.username}</span>
                {memberStatusText[member.userId] ? <span className="custom-status-text">{memberStatusText[member.userId]}</span> : null}
              </span>
              {inCall ? (
                <span className="room-member-call" title="In call" aria-label="In call">
                  <HugeiconsIcon icon={Call02Icon} size={14} aria-hidden />
                </span>
              ) : null}
              <span className="member-role">{member.role}</span>
              <span className={`room-member-presence ${presenceHidden ? '' : inRoom || memberPresence[member.userId] === 'online' ? 'friend-presence-online' : memberPresence[member.userId] === 'offline' ? 'friend-presence-offline' : ''}`}>
                <span className="badge-dot" aria-hidden="true" />
                {presenceHidden ? 'Hidden' : liveRoomMemberIds && presenceState === 'ready' ? (inRoom ? 'Here' : 'Away') : memberPresence[member.userId] === 'online' ? 'Online' : memberPresence[member.userId] === 'offline' ? 'Away' : presenceState === 'unavailable' ? 'Unknown' : 'Checking'}
              </span>
              {canRemove ? (
                <button
                  className="room-member-remove"
                  type="button"
                  onClick={() => void remove(member)}
                  disabled={pendingMemberId !== null}
                  aria-label={`Kick ${member.displayName} from room`}
                >
                  {pending && feedback === null ? 'Kicking…' : 'Kick'}
                </button>
              ) : null}
              {canBan ? (
                <button
                  className={styles.banButton}
                  type="button"
                  onClick={() => {
                    void confirmAction(`Ban ${member.displayName} from this room? They will be removed and cannot rejoin until you unban them.`, 'Ban member')
                      .then(confirmed => { if (confirmed) void ban(member); });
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

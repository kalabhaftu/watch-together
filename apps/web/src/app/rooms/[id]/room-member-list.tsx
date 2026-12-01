'use client';

import { useState } from 'react';
import type { RoomMember } from '../../room-contracts';
import { RoomRequestError } from '../../room-request';
import { removeRoomMember } from './room-members-client';

type Feedback = { kind: 'success' | 'error'; message: string } | null;
type PresenceState = 'loading' | 'ready' | 'unavailable';

type RoomMemberListProps = {
  roomId: string;
  ownerId: string;
  members: RoomMember[];
  canRemoveMembers: boolean;
  memberPresence: Record<string, 'online' | 'offline'>;
  memberStatusText: Record<string, string>;
  hiddenPresenceMembers: Set<string>;
  presenceState: PresenceState;
  onMemberRemoved: (memberId: string) => void;
};

export function RoomMemberList({
  roomId,
  ownerId,
  members,
  canRemoveMembers,
  memberPresence,
  memberStatusText,
  hiddenPresenceMembers,
  presenceState,
  onMemberRemoved,
}: RoomMemberListProps) {
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);

  async function removeMember(member: RoomMember) {
    if (
      !canRemoveMembers || removingMemberId !== null ||
      member.userId.toLowerCase() === ownerId.toLowerCase() || member.role.toLowerCase() === 'owner'
    ) return;

    setRemovingMemberId(member.userId);
    setFeedback(null);
    try {
      await removeRoomMember(roomId, member.userId);
      onMemberRemoved(member.userId);
      setFeedback({ kind: 'success', message: `${member.displayName} was removed from the room.` });
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: error instanceof RoomRequestError ? error.message : 'Could not remove this member. Try again.',
      });
    } finally {
      setRemovingMemberId(null);
    }
  }

  return (
    <>
      <ul className="member-list">
        {members.map((member) => {
          const isOwner = member.userId.toLowerCase() === ownerId.toLowerCase() || member.role.toLowerCase() === 'owner';
          const canRemove = canRemoveMembers && !isOwner;
          return (
            <li key={member.userId}>
              <span className="member-avatar" aria-hidden="true">{Array.from(member.displayName)[0]?.toUpperCase() ?? 'W'}</span>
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
                  onClick={() => void removeMember(member)}
                  disabled={removingMemberId !== null}
                  aria-label={`Remove ${member.displayName} from room`}
                >
                  {removingMemberId === member.userId ? 'Removing…' : 'Remove'}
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

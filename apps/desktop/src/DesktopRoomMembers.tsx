import { useState } from 'react';
import type { RoomDetail } from './desktop-contracts';

type DesktopRoomMembersProps = {
  room: RoomDetail;
  getInitials(value: string): string;
  removalPending: boolean;
  onRemoveMember(memberId: string): Promise<void>;
};

export function DesktopRoomMembers({ room, getInitials, removalPending, onRemoveMember }: DesktopRoomMembersProps) {
  const [pendingMemberId, setPendingMemberId] = useState<string | null>(null);

  const removeMember = async (memberId: string) => {
    setPendingMemberId(memberId);
    try {
      await onRemoveMember(memberId);
    } finally {
      setPendingMemberId(null);
    }
  };

  return (
    <article className="members-card">
      <div className="card-heading"><div><p className="eyebrow">Room access</p><h2>Members <span>{room.memberCount}/{room.maxMembers}</span></h2></div></div>
      {room.members.length ? (
        <ul className="member-list">
          {room.members.map((member) => {
            const canRemove = room.role === 'owner' && member.role !== 'owner' && member.userId !== room.ownerId;
            const isPending = pendingMemberId === member.userId;
            return (
              <li key={member.userId} className="member-row" aria-busy={isPending || undefined}>
                <span className="avatar" aria-hidden="true">{getInitials(member.displayName)}</span>
                <span className="member-copy"><strong>{member.displayName}</strong><small>@{member.username}</small></span>
                <span className={`role-badge${member.role === 'owner' ? ' role-owner' : ''}`}>{member.role === 'owner' ? 'Owner' : 'Member'}</span>
                {canRemove && (
                  <button
                    className="quiet-danger-button room-member-remove"
                    type="button"
                    aria-label={`Remove ${member.displayName} from room`}
                    disabled={removalPending}
                    onClick={() => void removeMember(member.userId)}
                  >
                    {isPending ? 'Removing…' : 'Remove'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : <p className="empty-inline">No member details are available.</p>}
    </article>
  );
}

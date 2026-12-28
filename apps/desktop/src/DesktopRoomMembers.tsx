import { useState } from 'react';
import type { RoomDetail } from './desktop-contracts';
import { DesktopProfileAvatar } from './DesktopProfileAvatar';
import { useDesktopRoomPresence } from './useDesktopRoomPresence';

type DesktopRoomMembersProps = {
  room: RoomDetail;
  viewerId: string;
  getInitials(value: string): string;
  moderationPending: boolean;
  onRemoveMember(memberId: string): Promise<void>;
  onBanMember(memberId: string): Promise<void>;
};

export function DesktopRoomMembers({ room, viewerId, getInitials, moderationPending, onRemoveMember, onBanMember }: DesktopRoomMembersProps) {
  const presence = useDesktopRoomPresence(room.id);
  const [pendingMemberId, setPendingMemberId] = useState<string | null>(null);
  const [confirmingBanId, setConfirmingBanId] = useState<string | null>(null);

  const removeMember = async (memberId: string) => {
    setPendingMemberId(memberId);
    try {
      await onRemoveMember(memberId);
    } finally {
      setPendingMemberId(null);
    }
  };

  const banMember = async (memberId: string) => {
    setPendingMemberId(memberId);
    try {
      await onBanMember(memberId);
      setConfirmingBanId(null);
    } finally {
      setPendingMemberId(null);
    }
  };

  return (
    <article className="members-card">
      <div className="card-heading"><div><h2>Members <span>{room.memberCount}/{room.maxMembers}</span></h2></div></div>
      {room.members.length ? (
        <ul className="member-list">
          {room.members.map((member) => {
            const canRemove = room.role === 'owner' && member.role !== 'owner' && member.userId !== room.ownerId;
            const isPending = pendingMemberId === member.userId;
            const memberPresence = presence?.find((entry) => entry.id.toLowerCase() === member.userId.toLowerCase());
            const presenceLabel = !memberPresence ? null : memberPresence.presenceHidden ? 'Hidden'
              : memberPresence.inRoom ? 'Here' : memberPresence.presence.status === 'online' ? 'Online' : 'Away';
            return (
              <li key={member.userId} className="member-row" aria-busy={isPending || undefined}>
                <DesktopProfileAvatar viewerId={viewerId} targetId={member.userId} initials={getInitials(member.displayName)} className="avatar" />
                <span className="member-copy">
                  <strong>{member.displayName}</strong><small>@{member.username}</small>
                  {memberPresence?.statusText ? <small>{memberPresence.statusText}</small> : null}
                </span>
                {presenceLabel ? <span className={`desktop-friend-presence${memberPresence?.presenceHidden ? '' : memberPresence?.presence.status === 'online' ? ' is-online' : ' is-offline'}`}>
                  <span aria-hidden="true" />{presenceLabel}
                </span> : null}
                <span className={`role-badge${member.role === 'owner' ? ' role-owner' : ''}`}>{member.role === 'owner' ? 'Owner' : 'Member'}</span>
                {canRemove && (
                  <span className="room-member-actions">
                    <button
                      className="quiet-danger-button room-member-remove"
                      type="button"
                      aria-label={`Remove ${member.displayName} from room`}
                      disabled={moderationPending}
                      onClick={() => void removeMember(member.userId)}
                    >
                      {isPending ? 'Removing…' : 'Remove'}
                    </button>
                    <button
                      className="text-button room-member-ban"
                      type="button"
                      aria-label={`Ban ${member.displayName} from room`}
                      aria-expanded={confirmingBanId === member.userId}
                      aria-controls={`room-member-ban-confirmation-${member.userId}`}
                      disabled={moderationPending}
                      onClick={() => setConfirmingBanId(member.userId)}
                    >
                      Ban
                    </button>
                    {confirmingBanId === member.userId ? (
                      <span id={`room-member-ban-confirmation-${member.userId}`} className="room-member-ban-confirmation" role="group" aria-label={`Confirm ban for ${member.displayName}`}>
                        <span>They cannot rejoin until you unban them.</span>
                        <button
                          className="quiet-danger-button room-member-ban-confirm"
                          type="button"
                          disabled={moderationPending}
                          onClick={() => void banMember(member.userId)}
                        >
                          {isPending ? 'Banning…' : 'Confirm ban'}
                        </button>
                        <button className="text-button" type="button" disabled={moderationPending} onClick={() => setConfirmingBanId(null)}>
                          Cancel
                        </button>
                      </span>
                    ) : null}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : <p className="empty-inline">No member details are available.</p>}
    </article>
  );
}

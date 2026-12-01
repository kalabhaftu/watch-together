import { useState } from 'react';
import type { RoomDetail } from './desktop-contracts';

type DesktopRoomOwnershipTransferProps = {
  room: RoomDetail;
  userId: string;
  pending: boolean;
  disabled: boolean;
  onTransfer(targetUserId: string): Promise<void>;
};

export function DesktopRoomOwnershipTransfer({ room, userId, pending, disabled, onTransfer }: DesktopRoomOwnershipTransferProps) {
  const [selectedUserId, setSelectedUserId] = useState('');
  const [confirmationTargetId, setConfirmationTargetId] = useState<string | null>(null);
  const availableMembers = room.members.filter((member) =>
    member.userId.toLowerCase() !== userId.toLowerCase() && member.role !== 'owner',
  );
  const selectedMember = availableMembers.find((member) =>
    member.userId.toLowerCase() === selectedUserId.toLowerCase(),
  ) ?? null;
  const confirmationTarget = availableMembers.find((member) =>
    member.userId.toLowerCase() === confirmationTargetId?.toLowerCase(),
  ) ?? null;

  const beginConfirmation = () => {
    if (selectedMember && !pending) setConfirmationTargetId(selectedMember.userId);
  };

  const cancelConfirmation = () => {
    if (!pending) setConfirmationTargetId(null);
  };

  return (
    <article className="room-ownership-card">
      <div>
        <p className="eyebrow">Owner controls</p>
        <h2>Transfer ownership</h2>
        <p className="card-description">Choose a current member. You will remain in the room as a member after the handoff.</p>
      </div>
      {availableMembers.length === 0 ? (
        <p className="room-ownership-empty">Add another member before transferring ownership.</p>
      ) : (
        <div className="room-ownership-form">
          <label className="field-label" htmlFor="desktop-room-owner-target">New owner</label>
          <select
            id="desktop-room-owner-target"
            value={selectedUserId}
            onChange={(event) => setSelectedUserId(event.currentTarget.value)}
            disabled={disabled || confirmationTarget !== null}
          >
            <option value="">Choose a current member</option>
            {availableMembers.map((member) => (
              <option key={member.userId} value={member.userId}>{member.displayName} (@{member.username})</option>
            ))}
          </select>
          <button
            className="secondary-button full-width"
            type="button"
            onClick={beginConfirmation}
            disabled={!selectedMember || disabled || confirmationTarget !== null}
          >
            Continue
          </button>
        </div>
      )}
      {confirmationTarget && (
        <div className="room-ownership-confirmation" role="group" aria-labelledby="desktop-room-ownership-confirmation-title">
          <h3 id="desktop-room-ownership-confirmation-title">Confirm ownership transfer</h3>
          <p>Transfer this room to {confirmationTarget.displayName}? They will become the owner, and you will become a member.</p>
          <div className="room-ownership-actions">
            <button className="primary-button full-width" type="button" onClick={() => void onTransfer(confirmationTarget.userId)} disabled={disabled}>
              {pending ? 'Transferring…' : `Transfer to ${confirmationTarget.displayName}`}
            </button>
            <button className="secondary-button full-width" type="button" onClick={cancelConfirmation} disabled={disabled}>Cancel</button>
          </div>
        </div>
      )}
    </article>
  );
}

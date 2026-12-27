'use client';
import { ThemeSelect } from '../../ui/theme-select';


import { useState } from 'react';
import type { RoomMember, RoomSummary } from '../../room-contracts';
import { transferRoomOwnership } from './room-ownership-client';
import { useAutoDismiss } from './use-auto-dismiss';

export function RoomOwnershipTransferPanel({
  roomId,
  ownerId,
  members,
  onTransferred,
}: {
  roomId: string;
  ownerId: string;
  members: RoomMember[];
  onTransferred: (room: RoomSummary, recipient: RoomMember) => void;
}) {
  const [selectedUserId, setSelectedUserId] = useState('');
  const [confirmationTargetId, setConfirmationTargetId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useAutoDismiss(error, () => setError(''), 8_000);
  const availableMembers = members.filter((member) =>
    member.userId.toLowerCase() !== ownerId.toLowerCase() && member.role.toLowerCase() !== 'owner',
  );
  const selectedMember = availableMembers.find((member) => member.userId === selectedUserId) ?? null;
  const confirmationTarget = availableMembers.find((member) => member.userId === confirmationTargetId) ?? null;

  function beginConfirmation() {
    if (!selectedMember || busy) return;
    setError('');
    setConfirmationTargetId(selectedMember.userId);
  }

  function cancelConfirmation() {
    if (busy) return;
    setConfirmationTargetId(null);
    setError('');
  }

  async function confirmTransfer() {
    if (!confirmationTarget || busy) return;
    setBusy(true);
    setError('');
    try {
      const room = await transferRoomOwnership(roomId, confirmationTarget.userId);
      onTransferred(room, confirmationTarget);
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : 'Could not transfer room ownership. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="room-ownership-transfer" aria-labelledby="room-ownership-transfer-title">
      <div>
        <h3 id="room-ownership-transfer-title">Transfer ownership</h3>
        <p>Choose a current room member. After the transfer, you will remain in the room as a member.</p>
      </div>
      {availableMembers.length === 0 ? (
        <p className="room-ownership-empty">Add another member before transferring ownership.</p>
      ) : (
        <div className="room-ownership-form">
          <label htmlFor="room-ownership-recipient">New owner</label>
          <ThemeSelect
            id="room-ownership-recipient"
            value={selectedUserId}
            onChange={(event) => setSelectedUserId(event.currentTarget.value)}
            disabled={busy || confirmationTargetId !== null}
          >
            <option value="">Choose a member</option>
            {availableMembers.map((member) => (
              <option key={member.userId} value={member.userId}>{member.displayName} (@{member.username})</option>
            ))}
          </ThemeSelect>
          <button className="button-secondary" type="button" onClick={beginConfirmation} disabled={!selectedMember || busy || confirmationTargetId !== null}>
            Continue
          </button>
        </div>
      )}
      {confirmationTarget ? (
        <div className="room-ownership-confirmation" role="group" aria-labelledby="room-ownership-confirmation-title">
          <h4 id="room-ownership-confirmation-title">Confirm ownership transfer</h4>
          <p>Transfer this room to {confirmationTarget.displayName}? They will become the owner, and you will become a member.</p>
          <div className="room-ownership-actions">
            <button className="button-primary" type="button" onClick={() => void confirmTransfer()} disabled={busy}>
              {busy ? 'Transferring…' : `Transfer to ${confirmationTarget.displayName}`}
            </button>
            <button className="button-secondary" type="button" onClick={cancelConfirmation} disabled={busy}>Cancel</button>
          </div>
        </div>
      ) : null}
      {error ? <p className="room-ownership-message is-error" role="alert">{error}</p> : null}
    </section>
  );
}

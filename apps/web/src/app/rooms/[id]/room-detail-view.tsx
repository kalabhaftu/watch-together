'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PlaybackPanel } from './playback-panel';
import { SharedBrowserPanel } from './shared-browser-panel';
import { RoomCommunicationPanel } from './communication/room-communication-panel';
import { ChatPanel } from './chat-panel';
import { WatchlistPanel } from './watchlist-panel';
import { RoomTargetedInvitationPanel } from '../room-targeted-invitation-panel';
import { RoomMetadataPanel } from './room-metadata-panel';
import { RoomMemberList } from './room-member-list';
import { RoomAccessPanel } from './room-access-panel';
import { RoomOwnershipTransferPanel } from './room-ownership-transfer-panel';
import { RoomCapacityPanel } from './room-capacity-panel';
import { RoomPasswordPanel } from './room-password-panel';
import { RoomInviteLinksPanel } from './room-invite-links-panel';
import { RoomActiveInvitesPanel } from './room-active-invites-panel';
import { RoomActivityPanel } from './room-activity-panel';
import { RoomBansPanel } from './room-bans-panel';
import { useRoomDetails } from './use-room-details';
import { createRoomDetailUpdates } from './room-detail-updates';
import { useRoomPresence } from './use-room-presence';
import { useRoomInviteLinks } from './use-room-invite-links';
import { useRoomActiveInvites } from './use-room-active-invites';
import { useRoomLeave } from './use-room-leave';

export function RoomDetailView({ roomId }: { roomId: string }) {
  const router = useRouter();
  const { state, details, setDetails, error, loadRoom } = useRoomDetails(roomId);
  const { memberPresence, memberStatusText, hiddenPresenceMembers, presenceState } = useRoomPresence(roomId, state, details);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [roomBanRevision, setRoomBanRevision] = useState(0);
  const roomUpdates = createRoomDetailUpdates(setDetails, setMessage);
  const inviteLinks = useRoomInviteLinks({ roomId, onBusyChange: setBusy, onMessage: setMessage });
  const activeInvites = useRoomActiveInvites(
    roomId,
    details?.room.role.toLowerCase() === 'owner',
    inviteLinks.invite?.id ?? null,
  );
  const leaveRoom = useRoomLeave({
    roomId,
    onBusyChange: setBusy,
    onMessage: setMessage,
    onLeft: () => {
      router.replace('/rooms');
      router.refresh();
    },
  });

  if (state === 'loading') return <p className="auth-status" role="status" aria-live="polite">Loading room…</p>;
  if (state === 'signed-out') {
    return (
      <div className="auth-result">
        <h2>Sign in to view this room</h2>
        <p>Room details are private. After signing in, open the invitation again if you are not a member yet.</p>
        <Link className="button-primary auth-action-link" href={`/login?next=${encodeURIComponent(`/rooms/${roomId}`)}`}>Sign in</Link>
      </div>
    );
  }
  if (state === 'unavailable' || !details) {
    return (
      <div className="auth-result" role="status">
        <h2>Room unavailable</h2>
        <p>{error}</p>
        <button className="button-secondary" type="button" onClick={() => void loadRoom()}>Try again</button>
        <Link href="/rooms">Back to rooms</Link>
      </div>
    );
  }

  const isOwner = details.room.role.toLowerCase() === 'owner';
  const canInvite = isOwner && !details.room.locked;
  const canRemoveMembers = isOwner;
  const canBanMembers = isOwner;
  const memberBanned = (memberId: string) => {
    roomUpdates.memberRemoved(memberId);
    setRoomBanRevision((revision) => revision + 1);
  };

  return (
    <div className="room-detail">
      <div className="room-detail-heading">
        <div className="room-avatar room-avatar-large" aria-hidden="true">{Array.from(details.room.name)[0]?.toUpperCase() ?? 'W'}</div>
        <div>
          <h2>{details.room.name}</h2>
          <p>{details.room.memberCount} / {details.room.maxMembers} {details.room.memberCount === 1 ? 'member' : 'members'} · You are {details.room.role}</p>
        </div>
      </div>

      <RoomMetadataPanel
        room={details.room}
        canEdit={isOwner}
        onUpdated={roomUpdates.updateMetadata}
      />
      <RoomAccessPanel
        room={details.room}
        onUpdated={roomUpdates.updateLock}
      />
      {isOwner ? (
        <RoomCapacityPanel
          room={details.room}
          onUpdated={roomUpdates.updateCapacity}
        />
      ) : null}
      {isOwner ? (
        <RoomPasswordPanel
          room={details.room}
          onUpdated={roomUpdates.updatePasswordProtection}
        />
      ) : null}
      {isOwner ? (
        <RoomOwnershipTransferPanel
          roomId={details.room.id}
          ownerId={details.room.ownerId}
          members={details.members}
          onTransferred={roomUpdates.ownershipTransferred}
        />
      ) : null}
      <PlaybackPanel roomId={details.room.id} role={details.room.role} />
      <SharedBrowserPanel
        roomId={details.room.id}
        ownerId={details.room.ownerId}
        isOwner={isOwner}
        members={details.members}
      />
      <RoomCommunicationPanel key={details.room.id} roomId={details.room.id} />
      <WatchlistPanel key={details.room.id} roomId={details.room.id} role={details.room.role} members={details.members} />
      <ChatPanel key={details.room.id} roomId={details.room.id} role={details.room.role} />

      <section className="room-members" aria-labelledby="members-title">
        <div className="room-section-heading">
          <div>
            <h3 id="members-title">Members</h3>
            <p>{presenceState === 'ready' ? 'Room presence updates every 30 seconds.' : presenceState === 'unavailable' ? 'Live presence is unavailable right now.' : 'Checking who is here.'}</p>
          </div>
          <span className="member-count" aria-label={`${details.room.memberCount} of ${details.room.maxMembers} members`}>
            {details.room.memberCount} / {details.room.maxMembers}
          </span>
        </div>
        <RoomMemberList
          roomId={details.room.id}
          ownerId={details.room.ownerId}
          members={details.members}
          canRemoveMembers={canRemoveMembers}
          canBanMembers={canBanMembers}
          memberPresence={memberPresence}
          memberStatusText={memberStatusText}
          hiddenPresenceMembers={hiddenPresenceMembers}
          presenceState={presenceState}
          onMemberRemoved={roomUpdates.memberRemoved}
          onMemberBanned={memberBanned}
        />
      </section>
      {isOwner ? <RoomBansPanel key={`${details.room.id}:${roomBanRevision}`} roomId={details.room.id} /> : null}

      <RoomInviteLinksPanel
        canCreate={canInvite}
        locked={isOwner && details.room.locked}
        busy={busy}
        invite={inviteLinks.invite}
        expiryMinutes={inviteLinks.expiryMinutes}
        maxUses={inviteLinks.maxUses}
        copied={inviteLinks.copied}
        onExpiryMinutesChange={inviteLinks.setExpiryMinutes}
        onMaxUsesChange={inviteLinks.setMaxUses}
        onCreate={inviteLinks.createInvite}
        onCopy={() => void inviteLinks.copyInvite()}
      />
      {isOwner ? (
        <RoomActiveInvitesPanel
          invites={activeInvites.invites}
          loading={activeInvites.loading}
          error={activeInvites.error}
          revokingId={activeInvites.revokingId}
          onRefresh={() => void activeInvites.refresh()}
          onRevoke={activeInvites.revoke}
          onRevoked={inviteLinks.clearInviteIfRevoked}
        />
      ) : null}

      {isOwner && details.room.locked ? (
        <p className="fine-print" role="status">Direct invitations are paused while the room is locked. Pending invitations can be accepted after you unlock it.</p>
      ) : canInvite ? (
        <RoomTargetedInvitationPanel roomId={details.room.id} members={details.members} />
      ) : null}

      <RoomActivityPanel key={details.room.id} roomId={details.room.id} />

      <div className="room-capability-note" role="status">
        <span className="note-marker" aria-hidden="true" />
        <span>Media loads directly in each member’s browser from the shared URL.</span>
      </div>
      {message ? <p className="form-message" role="status">{message}</p> : null}
      <div className="room-actions">
        <Link className="button-secondary" href="/rooms">All rooms</Link>
        {details.room.role === 'owner' ? (
          <span className="fine-print">Transfer ownership before leaving this room.</span>
        ) : (
          <button className="room-leave-button" type="button" onClick={() => void leaveRoom()} disabled={busy}>Leave room</button>
        )}
      </div>
    </div>
  );
}

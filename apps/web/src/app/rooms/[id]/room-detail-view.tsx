'use client';

import { HugeiconsIcon } from '@hugeicons/react';
import {
  Cancel01Icon,
  UserGroupIcon,
  Link01Icon,
  Bookmark01Icon,
  TimeQuarterIcon,
  Settings01Icon,
} from '@hugeicons/core-free-icons';
import { SectionSwitcher } from '../../ui/section-switcher';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { RoomHeader } from './room-header';
import { RoomWorkspace } from './room-workspace';
import { WatchlistPanel } from './watchlist-panel';
import { RoomTargetedInvitationPanel } from '../room-targeted-invitation-panel';
import { RoomMetadataPanel } from './room-metadata-panel';
import { RoomSettingsLinks } from './room-settings-links';
import { RoomMemberList } from './room-member-list';
import { RoomAccessPanel } from './room-access-panel';
import { RoomOwnershipTransferPanel } from './room-ownership-transfer-panel';
import { RoomCapacityPanel } from './room-capacity-panel';
import { RoomPasswordPanel } from './room-password-panel';
import { RoomSlugPanel } from './room-slug-panel';
import { RoomDeletionPanel } from './room-deletion-panel';
import { RoomLifecyclePanel } from './room-lifecycle-panel';
import { RoomTitleColorPanel } from './room-title-color-panel';
import { useRoomTitleColor } from './use-room-title-color';
import { RoomPlaybackPermissionsPanel } from './room-playback-permissions-panel';
import { RoomBufferingPauseSetting } from './room-buffering-pause-setting';
import { RoomChatPermissionsPanel } from './room-chat-permissions-panel';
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
import { useAutoDismiss } from './use-auto-dismiss';
import { ContentSkeleton } from '../../ui/content-skeleton';
import { ProductTour } from '../../tours/product-tour';

export function RoomDetailView({ roomId }: { roomId: string }) {
  const router = useRouter();
  const { state, details, setDetails, error, loadRoom, refreshRoom } = useRoomDetails(roomId);
  const titleColor = useRoomTitleColor(state === 'ready' ? details?.room.id ?? null : null);
  const { memberPresence, memberStatusText, hiddenPresenceMembers, liveRoomMemberIds, presenceState } = useRoomPresence(
    roomId,
    state,
    details,
    refreshRoom,
  );
  const toolsDialog = useRef<HTMLDialogElement>(null);
  const [toolsSection, setToolsSection] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [roomBanRevision, setRoomBanRevision] = useState(0);
  useAutoDismiss(message, () => setMessage(''), 10_000);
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

  useEffect(() => {
    if (state !== 'ready') return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshRoom();
    }, 30_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refreshRoom();
    };
    const onMembershipChanged = (event: Event) => {
      if (event instanceof CustomEvent && event.detail === roomId) void refreshRoom();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('watch:room-members-changed', onMembershipChanged);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('watch:room-members-changed', onMembershipChanged);
    };
  }, [refreshRoom, roomId, state]);

  const header = <RoomHeader roomId={roomId} room={details?.room ?? null} />;
  if (state === 'loading')
    return (
      <div className="room-detail">
        {header}
        <ContentSkeleton layout="room" label="Loading room" />
      </div>
    );
  if (state === 'signed-out') {
    return (
      <div className="room-detail">
        {header}
        <div className="auth-result">
          <h2>Sign in to view this room</h2>
          <p>Room details are private. After signing in, open the invitation again if you are not a member yet.</p>
          <Link
            className="button-primary auth-action-link"
            href={`/login?next=${encodeURIComponent(`/rooms/${roomId}`)}`}
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }
  if (state === 'unavailable' || !details) {
    return (
      <div className="room-detail">
        {header}
        <div className="auth-result" role="status">
          <h2>Room unavailable</h2>
          <p>{error}</p>
          <button className="button-secondary" type="button" onClick={() => void loadRoom()}>
            Try again
          </button>
          <Link href="/rooms">Back to rooms</Link>
        </div>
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
      <ProductTour kind="room" roomId={details.room.id} />
      <RoomHeader roomId={roomId} room={details.room} titleColor={titleColor.color} />
      <RoomWorkspace
        roomId={details.room.id}
        role={details.room.role}
        ownerId={details.room.ownerId}
        isOwner={isOwner}
        members={details.members}
        memberPresence={memberPresence}
        memberStatusText={memberStatusText}
        hiddenPresenceMembers={hiddenPresenceMembers}
        liveRoomMemberIds={liveRoomMemberIds}
        presenceState={presenceState}
        onMemberRemoved={roomUpdates.memberRemoved}
        onRefreshMembers={() => void refreshRoom()}
        onOpenTools={() => { setToolsSection(undefined); toolsDialog.current?.showModal(); }}
        onInvite={canInvite ? () => {
          setToolsSection('Invite');
          toolsDialog.current?.showModal();
          inviteLinks.ensureInvite();
        } : undefined}
      />
      <dialog className="room-tools-dialog" ref={toolsDialog} aria-labelledby="room-tools-title"
        onClose={() => setMessage('')}>
        <header>
          <h2 id="room-tools-title">Room options</h2>
          <button type="button" aria-label="Close room options" onClick={() => toolsDialog.current?.close()}>
            <HugeiconsIcon icon={Cancel01Icon} size={22} aria-hidden />
          </button>
        </header>
        {message && <p className="form-message" role="status">{message}</p>}
        <SectionSwitcher
          selected={toolsSection ?? 'Members'}
          label="Room management"
          onSelect={(section) => {
            setToolsSection(section);
            if (section === 'Invite' && canInvite) inviteLinks.ensureInvite();
          }}
          sections={[
            {
              label: 'Members',
              icon: UserGroupIcon,
              content: (
                <>
                  <section className="room-members" aria-labelledby="members-title">
                    <div className="room-section-heading">
                      <div>
                        <h3 id="members-title">Members</h3>
                        <p>
                          {presenceState === 'ready'
                            ? 'Presence updates every 30 seconds.'
                            : presenceState === 'unavailable'
                              ? 'Live presence is unavailable right now.'
                              : 'Checking who is here.'}
                        </p>
                      </div>
                      <span
                        className="member-count"
                        aria-label={`${details.room.memberCount} of ${details.room.maxMembers} members`}
                      >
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
                  {isOwner ? (
                    <RoomBansPanel key={`bans:${details.room.id}:${roomBanRevision}`} roomId={details.room.id} />
                  ) : null}
                </>
              ),
            },
            ...(isOwner
              ? [
                  {
                    label: 'Invite',
                    icon: Link01Icon,
                    content: (
                      <>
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
                          onEnsure={inviteLinks.ensureInvite}
                          onCopy={() => void inviteLinks.copyInvite()}
                          onCopyLink={() => void inviteLinks.copyInvite(undefined, 'link')}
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
                          <p className="fine-print" role="status">
                            Direct invitations are paused while the room is locked. Pending invitations can be accepted
                            after you unlock it.
                          </p>
                        ) : canInvite ? (
                          <RoomTargetedInvitationPanel roomId={details.room.id} members={details.members} />
                        ) : null}
                      </>
                    ),
                  },
                ]
              : []),
            {
              label: 'Watchlist',
              icon: Bookmark01Icon,
              content: (
                <WatchlistPanel
                  key={`watchlist:${details.room.id}`}
                  roomId={details.room.id}
                  role={details.room.role}
                  members={details.members}
                />
              ),
            },
            {
              label: 'Activity',
              icon: TimeQuarterIcon,
              content: <RoomActivityPanel key={`activity:${details.room.id}`} roomId={details.room.id} />,
            },
            {
              label: 'Settings',
              icon: Settings01Icon,
              content: (
                <>
                  <section aria-label="Room help">
                    <h3>Help</h3>
                    <button type="button" className="button-secondary" onClick={() => {
                      toolsDialog.current?.close();
                      window.dispatchEvent(new Event('watch:replay-room-tour'));
                    }}>Replay room guide</button>
                  </section>
                  <RoomMetadataPanel
                    key={`metadata:${details.room.id}`}
                    room={details.room}
                    canEdit={isOwner}
                    onUpdated={roomUpdates.updateMetadata}
                  />
                  <RoomAccessPanel
                    key={`access:${details.room.id}`}
                    room={details.room}
                    onUpdated={roomUpdates.updateLock}
                  />
                  <RoomSettingsLinks roomId={details.room.id} isOwner={isOwner}
                    isModerator={details.room.isModerator} coverRevision={details.room.coverRevision} />
                  {isOwner ? (
                    <Link className="button-secondary" href={`/rooms/${encodeURIComponent(details.room.id)}/reports`}>Review message reports</Link>
                  ) : null}
                  {isOwner ? <RoomPlaybackPermissionsPanel key={`playback-permissions:${details.room.id}`} roomId={details.room.id} /> : null}
                  {isOwner ? <RoomBufferingPauseSetting key={`buffering-pause:${details.room.id}`} roomId={details.room.id} /> : null}
                  {isOwner ? <RoomChatPermissionsPanel key={`chat-permissions:${details.room.id}`} roomId={details.room.id} /> : null}
                  {isOwner ? (
                    <RoomCapacityPanel
                      key={`capacity:${details.room.id}`}
                      room={details.room}
                      onUpdated={roomUpdates.updateCapacity}
                    />
                  ) : null}
                  {isOwner ? (
                    <RoomPasswordPanel
                      key={`password:${details.room.id}`}
                      room={details.room}
                      onUpdated={roomUpdates.updatePasswordProtection}
                    />
                  ) : null}
                  {isOwner ? <RoomSlugPanel key={`slug:${details.room.id}`} roomId={details.room.id} /> : null}
                  {isOwner ? <RoomTitleColorPanel key={`title-color:${details.room.id}`} state={titleColor} /> : null}
                  {isOwner ? (
                    <RoomOwnershipTransferPanel
                      key={`transfer:${details.room.id}`}
                      roomId={details.room.id}
                      ownerId={details.room.ownerId}
                      members={details.members}
                      onTransferred={roomUpdates.ownershipTransferred}
                    />
                  ) : null}
                  <RoomLifecyclePanel key={`lifecycle:${details.room.id}`} roomId={details.room.id} />
                  {details.room.role === 'owner' ? <p className="fine-print">Transfer ownership before leaving this room.</p> : (
                    <button className="room-leave-button" type="button" onClick={() => void leaveRoom()} disabled={busy}>Leave room</button>
                  )}
                  {isOwner ? <RoomDeletionPanel key={`delete:${details.room.id}`} roomId={details.room.id} /> : null}
                </>
              ),
            },
          ]}
        />
      </dialog>
      {message ? (
        <p className="form-message" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}

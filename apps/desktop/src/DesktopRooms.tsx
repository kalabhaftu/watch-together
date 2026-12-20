import { lazy, Suspense, type FormEvent } from 'react';
import type { DesktopAction, Invite, RoomDetail, RoomSummary } from './desktop-contracts';
import { DesktopRoomSettings } from './DesktopRoomSettings';
import { DesktopRoomMembers } from './DesktopRoomMembers';
import { DesktopRoomAccess } from './DesktopRoomAccess';
import { DesktopRoomCapacity } from './DesktopRoomCapacity';
import { DesktopRoomPassword } from './DesktopRoomPassword';
import { DesktopRoomOwnershipTransfer } from './DesktopRoomOwnershipTransfer';
import { DesktopRoomJoinCard } from './DesktopRoomJoinCard';
import { DesktopRoomInviteCreation } from './DesktopRoomInviteCreation';
import { DesktopRoomInviteManagement } from './DesktopRoomInviteManagement';
import { useDesktopRoomInviteManagement } from './useDesktopRoomInviteManagement';
import type { RoomMetadataUpdate } from './desktop-room-metadata';
import { DesktopRoomInvitations } from './DesktopRoomInvitations';
import { DesktopWatchlist } from './DesktopWatchlist';
import { RoomChat } from './RoomChat';
import { DesktopRoomActivityPanel } from './DesktopRoomActivityPanel';
import { DesktopRoomFavoriteButton } from './DesktopRoomFavoriteButton';
import { DesktopRoomBansPanel } from './DesktopRoomBansPanel';
import type { DesktopPlaybackSettingsState } from './useDesktopPlaybackSettings';

const DesktopPlayback = lazy(() =>
  import('./DesktopPlayback').then(({ DesktopPlayback: Component }) => ({ default: Component })),
);
const DesktopRoomVoice = lazy(() =>
  import('./DesktopRoomVoice').then(({ DesktopRoomVoice: Component }) => ({ default: Component })),
);

type CopyState = 'idle' | 'copied' | 'failed';

type DesktopRoomsProps = {
  playbackSettings: DesktopPlaybackSettingsState;
  rooms: RoomSummary[];
  roomsLoading: boolean;
  roomsError: string;
  selectedRoom: RoomDetail | null;
  roomLoading: boolean;
  roomName: string;
  createdInvite: Invite | null;
  copyState: CopyState;
  action: DesktopAction;
  userId: string;
  getInitials: (value: string) => string;
  onRoomNameChange: (value: string) => void;
  onLoadRooms: () => void;
  onOpenRoom: (roomId: string) => void;
  onCreateRoom: (event: FormEvent<HTMLFormElement>) => void;
  onInviteJoined: (room: RoomSummary) => void | Promise<void>;
  onLeaveRoom: () => void;
  onCreateInvite: () => void;
  onCopyInvite: () => void;
  onRoomMetadataSaved: (room: RoomMetadataUpdate['room']) => void;
  pendingFavoriteRoomIds: ReadonlySet<string>;
  setRoomFavorite: (roomId: string, favorite: boolean) => Promise<void>;
  onRemoveRoomMember: (memberId: string) => Promise<void>;
  onBanRoomMember: (memberId: string) => Promise<void>;
  onSetRoomLocked: (locked: boolean) => Promise<void>;
  onSetRoomCapacity: (maxMembers: number) => Promise<void>;
  onSetRoomPassword: (password: string | null) => Promise<boolean>;
  onTransferRoomOwnership: (targetUserId: string) => Promise<void>;
  onInviteRevoked: (inviteId: string) => void;
  onBackToRooms: () => void;
};

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

export function DesktopRooms({
  playbackSettings,
  rooms,
  roomsLoading,
  roomsError,
  selectedRoom,
  roomLoading,
  roomName,
  createdInvite,
  copyState,
  action,
  userId,
  getInitials,
  onRoomNameChange,
  onLoadRooms,
  onOpenRoom,
  onCreateRoom,
  onInviteJoined,
  onLeaveRoom,
  onCreateInvite,
  onCopyInvite,
  onRoomMetadataSaved,
  pendingFavoriteRoomIds,
  setRoomFavorite,
  onRemoveRoomMember,
  onBanRoomMember,
  onSetRoomLocked,
  onSetRoomCapacity,
  onSetRoomPassword,
  onTransferRoomOwnership,
  onInviteRevoked,
  onBackToRooms,
}: DesktopRoomsProps) {
  const inviteManagement = useDesktopRoomInviteManagement(
    selectedRoom?.id ?? null,
    selectedRoom?.role === 'owner',
  );

  if (selectedRoom) {
    const memberCountLabel = `${selectedRoom.memberCount} of ${selectedRoom.maxMembers} members`;

    return (
      <section aria-labelledby="room-title">
        <div className="section-heading room-detail-heading">
          <div>
            <button className="back-link" type="button" onClick={onBackToRooms}>← All rooms</button>
            <p className="eyebrow room-eyebrow">Private room · {selectedRoom.role === 'owner' ? 'Owner' : 'Member'}</p>
            <h1 id="room-title" className="section-title">{selectedRoom.name}</h1>
            <p className="section-description">{memberCountLabel} · Created {formatDate(selectedRoom.createdAt)}</p>
          </div>
          <div className="room-heading-actions">
            <button className="secondary-button" type="button" onClick={() => onOpenRoom(selectedRoom.id)} disabled={roomLoading}>{roomLoading ? 'Refreshing…' : 'Refresh'}</button>
            {selectedRoom.role === 'member' && <button className="quiet-danger-button" type="button" onClick={onLeaveRoom} disabled={action === 'leave-room'}>{action === 'leave-room' ? 'Leaving…' : 'Leave room'}</button>}
          </div>
        </div>

        <div className="room-grid">
          <div className="room-main-column">
            <Suspense fallback={<p className="section-description" role="status">Loading playback controls…</p>}>
              <DesktopPlayback key={selectedRoom.id} roomId={selectedRoom.id} role={selectedRoom.role} accountId={userId} playbackSettings={playbackSettings} />
            </Suspense>
            <Suspense fallback={<p className="section-description" role="status">Loading voice controls…</p>}>
              <DesktopRoomVoice
                key={`voice-${selectedRoom.id}`}
                roomId={selectedRoom.id}
                accountId={userId}
                accountQualityMode={playbackSettings.dataSaverMode}
                accountQualityLoading={playbackSettings.loading}
              />
            </Suspense>
            <DesktopWatchlist key={`watchlist-${selectedRoom.id}`} roomId={selectedRoom.id} role={selectedRoom.role} userId={userId} />
            <RoomChat key={selectedRoom.id} roomId={selectedRoom.id} accountId={userId} ownerId={selectedRoom.ownerId} />
            <DesktopRoomActivityPanel key={`activity-${selectedRoom.id}`} roomId={selectedRoom.id} />

            <DesktopRoomMembers
              room={selectedRoom}
              viewerId={userId}
              getInitials={getInitials}
              moderationPending={action === 'remove-room-member' || action === 'ban-room-member'}
              onRemoveMember={onRemoveRoomMember}
              onBanMember={onBanRoomMember}
            />
          </div>

          <aside className="room-side-column" aria-label="Room options">
            <DesktopRoomAccess
              room={selectedRoom}
              pending={action === 'lock-room'}
              onSetLocked={onSetRoomLocked}
            />
            {selectedRoom.role === 'owner' && (
              <DesktopRoomCapacity
                room={selectedRoom}
                saving={action === 'update-room-capacity'}
                onSave={onSetRoomCapacity}
              />
            )}
            {selectedRoom.role === 'owner' && (
              <DesktopRoomPassword
                key={`password-${selectedRoom.id}`}
                room={selectedRoom}
                disabled={action !== null}
                onSave={onSetRoomPassword}
              />
            )}
            {selectedRoom.role === 'owner' && (
              <DesktopRoomOwnershipTransfer
                key={selectedRoom.id}
                room={selectedRoom}
                userId={userId}
                pending={action === 'transfer-room-ownership'}
                disabled={action !== null}
                onTransfer={onTransferRoomOwnership}
              />
            )}
            {selectedRoom.role === 'owner' && (
              <DesktopRoomInviteCreation
                room={selectedRoom}
                action={action}
                disabled={action !== null || inviteManagement.refreshing || inviteManagement.revokingId !== null}
                createdInvite={createdInvite}
                copyState={copyState}
                onCreateInvite={onCreateInvite}
                onCopyInvite={onCopyInvite}
              />
            )}
            {selectedRoom.role === 'owner' && (
              <DesktopRoomInviteManagement
                key={selectedRoom.id}
                invites={inviteManagement.invites}
                refreshing={inviteManagement.refreshing}
                revokingId={inviteManagement.revokingId}
                error={inviteManagement.error}
                notice={inviteManagement.notice}
                disabled={action !== null}
                onRefresh={() => void inviteManagement.refresh()}
                onRevoke={inviteManagement.revoke}
                onInviteRevoked={onInviteRevoked}
              />
            )}
            {selectedRoom.role === 'owner' && <DesktopRoomBansPanel key={`bans-${selectedRoom.id}`} roomId={selectedRoom.id} />}
            <article className="room-info-card">
              <p className="eyebrow">Room details</p>
              {selectedRoom.description ? <p className="room-description">{selectedRoom.description}</p> : <p className="room-description room-description-empty">No description yet.</p>}
              <dl className="compact-details">
                <div><dt>Created</dt><dd>{formatDate(selectedRoom.createdAt)}</dd></div>
                <div><dt>Your role</dt><dd>{selectedRoom.role === 'owner' ? 'Owner' : 'Member'}</dd></div>
                <div><dt>Access</dt><dd>{selectedRoom.passwordProtected ? 'Password protected' : 'Private to room members'}</dd></div>
              </dl>
            </article>
            {selectedRoom.role === 'owner' && (
              <DesktopRoomSettings
                key={selectedRoom.id}
                room={selectedRoom}
                onSaved={onRoomMetadataSaved}
              />
            )}
          </aside>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="rooms-title">
      <div className="section-heading rooms-heading">
        <div><p className="eyebrow">Your watch spaces</p><h1 id="rooms-title" className="section-title">Rooms</h1><p className="section-description">Private spaces to plan a night in and invite your friends.</p></div>
        <button className="secondary-button" type="button" onClick={onLoadRooms} disabled={roomsLoading}>{roomsLoading ? 'Refreshing…' : 'Refresh rooms'}</button>
      </div>

      {roomsError && <div className="inline-alert room-load-alert" role="alert"><span>{roomsError}</span><button className="text-button" type="button" onClick={onLoadRooms}>Retry</button></div>}

      <div className="room-actions-grid">
        <article className="action-card create-room-card">
          <div className="action-card-symbol" aria-hidden="true">+</div>
          <p className="eyebrow">Start together</p>
          <h2>Create a room</h2>
          <p>Make a private space and invite people with a link.</p>
          <form className="room-form" onSubmit={onCreateRoom}>
            <label className="field-label" htmlFor="new-room-name">Room name</label>
                <input id="new-room-name" maxLength={160} required placeholder="Friday film night" value={roomName} onChange={(event) => onRoomNameChange(Array.from(event.currentTarget.value).slice(0, 80).join(''))} />
            <button className="primary-button full-width" type="submit" disabled={action === 'create-room'}>{action === 'create-room' ? 'Creating room…' : 'Create room'}</button>
          </form>
        </article>
        <DesktopRoomJoinCard disabled={action !== null} onJoined={onInviteJoined} />
      </div>

      <div className="rooms-list-header"><div><p className="eyebrow">Private to you</p><h2>Your rooms <span>{rooms.length}</span></h2></div></div>
      {roomsLoading && rooms.length === 0 ? <p className="loading-inline" role="status">Loading your rooms…</p> : rooms.length ? (
        <div className="room-card-list">
          {rooms.map((room) => (
            <article className={`room-card${room.isFavorite ? ' room-card-favorited' : ''}`} key={room.id}>
              <button className="room-card-open" type="button" onClick={() => onOpenRoom(room.id)}>
                <span className="room-card-art" aria-hidden="true">{getInitials(room.name)}</span>
                <span className="room-card-copy"><span className="room-card-name">{room.name}</span><span className="room-card-meta">{room.role === 'owner' ? 'Owner' : 'Member'} · {room.memberCount}/{room.maxMembers} members{room.passwordProtected ? ' · Password protected' : ''}</span></span>
                <span className="room-card-arrow" aria-hidden="true">→</span>
              </button>
              <DesktopRoomFavoriteButton
                roomName={room.name}
                isFavorite={room.isFavorite}
                pending={pendingFavoriteRoomIds.has(room.id)}
                onToggle={() => void setRoomFavorite(room.id, !room.isFavorite)}
              />
            </article>
          ))}
        </div>
      ) : <div className="empty-rooms"><span className="empty-orbit" aria-hidden="true">✦</span><h3>Your next movie night starts here.</h3><p>Create a room or join one with an invite link.</p></div>}
      <DesktopRoomInvitations onOpenRoom={onOpenRoom} />
    </section>
  );
}

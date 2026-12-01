import type { FormEvent } from 'react';
import type { DesktopAction, Invite, RoomDetail, RoomSummary } from './desktop-contracts';
import { DesktopRoomSettings } from './DesktopRoomSettings';
import { DesktopRoomMembers } from './DesktopRoomMembers';
import { DesktopRoomAccess } from './DesktopRoomAccess';
import { DesktopRoomCapacity } from './DesktopRoomCapacity';
import { DesktopRoomOwnershipTransfer } from './DesktopRoomOwnershipTransfer';
import type { RoomMetadataUpdate } from './desktop-room-metadata';
import { DesktopPlayback } from './DesktopPlayback';
import { DesktopRoomInvitations } from './DesktopRoomInvitations';
import { DesktopWatchlist } from './DesktopWatchlist';
import { RoomChat } from './RoomChat';

type CopyState = 'idle' | 'copied' | 'failed';

type DesktopRoomsProps = {
  rooms: RoomSummary[];
  roomsLoading: boolean;
  roomsError: string;
  selectedRoom: RoomDetail | null;
  roomLoading: boolean;
  roomName: string;
  inviteInput: string;
  createdInvite: Invite | null;
  copyState: CopyState;
  action: DesktopAction;
  userId: string;
  getInitials: (value: string) => string;
  onRoomNameChange: (value: string) => void;
  onInviteInputChange: (value: string) => void;
  onLoadRooms: () => void;
  onOpenRoom: (roomId: string) => void;
  onCreateRoom: (event: FormEvent<HTMLFormElement>) => void;
  onJoinRoom: (event: FormEvent<HTMLFormElement>) => void;
  onLeaveRoom: () => void;
  onCreateInvite: () => void;
  onCopyInvite: () => void;
  onRoomMetadataSaved: (room: RoomMetadataUpdate['room']) => void;
  onRemoveRoomMember: (memberId: string) => Promise<void>;
  onSetRoomLocked: (locked: boolean) => Promise<void>;
  onSetRoomCapacity: (maxMembers: number) => Promise<void>;
  onTransferRoomOwnership: (targetUserId: string) => Promise<void>;
  onBackToRooms: () => void;
};

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

export function DesktopRooms({
  rooms,
  roomsLoading,
  roomsError,
  selectedRoom,
  roomLoading,
  roomName,
  inviteInput,
  createdInvite,
  copyState,
  action,
  userId,
  getInitials,
  onRoomNameChange,
  onInviteInputChange,
  onLoadRooms,
  onOpenRoom,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onCreateInvite,
  onCopyInvite,
  onRoomMetadataSaved,
  onRemoveRoomMember,
  onSetRoomLocked,
  onSetRoomCapacity,
  onTransferRoomOwnership,
  onBackToRooms,
}: DesktopRoomsProps) {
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
            <DesktopPlayback key={selectedRoom.id} roomId={selectedRoom.id} role={selectedRoom.role} />
            <DesktopWatchlist key={`watchlist-${selectedRoom.id}`} roomId={selectedRoom.id} role={selectedRoom.role} userId={userId} />
            <RoomChat key={selectedRoom.id} roomId={selectedRoom.id} />

            <DesktopRoomMembers
              room={selectedRoom}
              getInitials={getInitials}
              removalPending={action === 'remove-room-member'}
              onRemoveMember={onRemoveRoomMember}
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
              <article className="invite-card">
                <div className="card-heading"><div><p className="eyebrow">Bring your people</p><h2>Invite to room</h2></div><span className="invite-mark" aria-hidden="true">↗</span></div>
                <p className="card-description">{selectedRoom.locked ? 'Unlock the room before creating invitations.' : 'Create a private link that can be used up to 5 times and expires in 24 hours.'}</p>
                <button className="primary-button full-width" type="button" onClick={onCreateInvite} disabled={action === 'invite' || selectedRoom.locked}>{action === 'invite' ? 'Creating invite…' : createdInvite ? 'Create another link' : 'Create invite link'}</button>
                {createdInvite && (
                  <div className="created-invite" aria-live="polite">
                    <p className="invite-expiry">Expires {formatDate(createdInvite.expiresAt)} · {createdInvite.maxUses} uses</p>
                    <label className="field-label" htmlFor="created-invite-url">Invite link</label>
                    <input id="created-invite-url" className="invite-url" readOnly value={createdInvite.inviteUrl} onFocus={(event) => event.currentTarget.select()} />
                    <button className="secondary-button full-width" type="button" onClick={onCopyInvite}>{copyState === 'copied' ? 'Copied' : 'Copy link'}</button>
                    {copyState === 'failed' && <p className="field-hint" role="status">Copy was unavailable. Select the link above and copy it.</p>}
                  </div>
                )}
              </article>
            )}
            <article className="room-info-card">
              <p className="eyebrow">Room details</p>
              {selectedRoom.description ? <p className="room-description">{selectedRoom.description}</p> : <p className="room-description room-description-empty">No description yet.</p>}
              <dl className="compact-details">
                <div><dt>Created</dt><dd>{formatDate(selectedRoom.createdAt)}</dd></div>
                <div><dt>Your role</dt><dd>{selectedRoom.role === 'owner' ? 'Owner' : 'Member'}</dd></div>
                <div><dt>Access</dt><dd>Private to room members</dd></div>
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
        <article className="action-card join-room-card">
          <div className="action-card-symbol join-symbol" aria-hidden="true">↗</div>
          <p className="eyebrow">Got an invite?</p>
          <h2>Join a room</h2>
          <p>Paste a room invite link or its 43 character token.</p>
          <form className="room-form" onSubmit={onJoinRoom}>
            <label className="field-label" htmlFor="invite-input">Invite link or token</label>
            <input id="invite-input" autoComplete="off" required placeholder="https://…/join#invite=…" value={inviteInput} onChange={(event) => onInviteInputChange(event.target.value)} />
            <button className="secondary-button full-width" type="submit" disabled={action === 'join-room'}>{action === 'join-room' ? 'Joining room…' : 'Join room'}</button>
          </form>
        </article>
      </div>

      <div className="rooms-list-header"><div><p className="eyebrow">Private to you</p><h2>Your rooms <span>{rooms.length}</span></h2></div></div>
      {roomsLoading && rooms.length === 0 ? <p className="loading-inline" role="status">Loading your rooms…</p> : rooms.length ? (
        <div className="room-card-list">
          {rooms.map((room) => (
            <button className="room-card" key={room.id} type="button" onClick={() => onOpenRoom(room.id)}>
              <span className="room-card-art" aria-hidden="true">{getInitials(room.name)}</span>
              <span className="room-card-copy"><span className="room-card-name">{room.name}</span><span className="room-card-meta">{room.role === 'owner' ? 'Owner' : 'Member'} · {room.memberCount}/{room.maxMembers} members</span></span>
              <span className="room-card-arrow" aria-hidden="true">→</span>
            </button>
          ))}
        </div>
      ) : <div className="empty-rooms"><span className="empty-orbit" aria-hidden="true">✦</span><h3>Your next movie night starts here.</h3><p>Create a room or join one with an invite link.</p></div>}
      <DesktopRoomInvitations onOpenRoom={onOpenRoom} />
    </section>
  );
}

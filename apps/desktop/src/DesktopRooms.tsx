import { ArrowLeft01Icon, ArrowRight01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { DesktopAction, Invite, RoomDetail, RoomSummary } from './desktop-contracts';
import { DesktopCreateRoomForm } from './DesktopCreateRoomForm';
import { DesktopRoomJoinCard } from './DesktopRoomJoinCard';
import type { RoomMetadataUpdate } from './desktop-room-metadata';
import { DesktopRoomInvitations } from './DesktopRoomInvitations';
import { DesktopRoomFavoriteButton } from './DesktopRoomFavoriteButton';
import type { DesktopPlaybackSettingsState } from './useDesktopPlaybackSettings';
import type { DesktopRoomInviteOptions } from './desktop-room-invite-options';
import { DesktopRoomWorkspace } from './DesktopRoomWorkspace';
import { DesktopScreeningRoomPicker } from './DesktopScreeningRoomPicker';

type CopyState = 'idle' | 'copied' | 'failed';

export type DesktopRoomsProps = {
  catalogRoomName?: string | null;
  onCatalogRoomNameUsed?(): void;
  playbackSettings: DesktopPlaybackSettingsState;
  rooms: RoomSummary[];
  roomsLoading: boolean;
  roomsError: string;
  selectedRoom: RoomDetail | null;
  roomLoading: boolean;
  createdInvite: Invite | null;
  copyState: CopyState;
  action: DesktopAction;
  userId: string;
  getInitials: (value: string) => string;
  onLoadRooms: () => void;
  onCreationBusyChange: (busy: boolean) => void;
  onOpenRoom: (roomId: string) => void;
  onInviteJoined: (room: RoomSummary) => void | Promise<void>;
  onLeaveRoom: () => void;
  onCreateInvite: (options: DesktopRoomInviteOptions) => void;
  onCopyInvite: (format?: 'code' | 'link') => void;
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

export function DesktopRooms(props: DesktopRoomsProps) {
  const {
  catalogRoomName,
  onCatalogRoomNameUsed,
  playbackSettings,
  rooms,
  roomsLoading,
  roomsError,
  selectedRoom,
  roomLoading,
  createdInvite,
  copyState,
  action,
  userId,
  getInitials,
  onLoadRooms,
  onCreationBusyChange,
  onOpenRoom,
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
} = props;
  if (selectedRoom) {
    return <DesktopRoomWorkspace key={selectedRoom.id} {...props} selectedRoom={selectedRoom} />;
  }

  return (
    <section aria-labelledby="rooms-title">
      <div className="section-heading rooms-heading">
        <h1 id="rooms-title" className="section-title">Rooms</h1>
        <button className="secondary-button" type="button" onClick={onLoadRooms} disabled={roomsLoading}>{roomsLoading ? 'Refreshing…' : 'Refresh rooms'}</button>
      </div>

      {roomsError && <div className="inline-alert room-load-alert" role="alert"><span>{roomsError}</span><button className="text-button" type="button" onClick={onLoadRooms}>Retry</button></div>}

      <div className="room-actions-grid">
        <article className="action-card create-room-card">
          <h2>Create a room</h2>
          <DesktopCreateRoomForm disabled={action !== null} initialName={catalogRoomName} onInitialNameUsed={onCatalogRoomNameUsed} onOpenRoom={onOpenRoom}
            onRefreshRooms={onLoadRooms} onBusyChange={onCreationBusyChange} />
        </article>
        <DesktopRoomJoinCard disabled={action !== null} onJoined={onInviteJoined} />
      </div>

      <div className="rooms-list-header"><h2>Your rooms <span>{rooms.length}</span></h2></div>
      {roomsLoading && rooms.length === 0 ? <p className="loading-inline" role="status">Loading your rooms…</p> : rooms.length ? (
        <div className="room-card-list">
          {rooms.map((room) => (
            <article className={`room-card${room.isFavorite ? ' room-card-favorited' : ''}`} key={room.id}>
              <button className="room-card-open" type="button" onClick={() => onOpenRoom(room.id)}>
                <span className="room-card-art" aria-hidden="true">{getInitials(room.name)}</span>
                <span className="room-card-copy"><span className="room-card-name">{room.name}</span><span className="room-card-meta">{room.role === 'owner' ? 'Owner' : 'Member'} · {room.memberCount}/{room.maxMembers} members{room.passwordProtected ? ' · Password protected' : ''}</span></span>
                <span className="room-card-arrow" aria-hidden="true"><HugeiconsIcon icon={ArrowRight01Icon} size={18} /></span>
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
      ) : <p className="empty-rooms">No rooms yet. Create one or join with an invitation link.</p>}
      <DesktopRoomInvitations onOpenRoom={onOpenRoom} />
      {!roomsLoading && !roomsError && <DesktopScreeningRoomPicker rooms={rooms} />}
    </section>
  );
}

import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon, CompassIcon, FolderVideoIcon, MeetingRoomIcon, PlusSignIcon, Refresh01Icon, UserGroupIcon } from '@hugeicons/core-free-icons';
import type { DesktopMainView, RoomSummary } from './desktop-contracts';
import { DesktopHomeOnlineFriends } from './DesktopHomeOnlineFriends';
import { DesktopHomeRecentHistory } from './DesktopHomeRecentHistory';
import { DesktopHomeServiceHealth } from './DesktopHomeServiceHealth';

type DesktopHomeProps = {
  apiOrigin: string;
  rooms: RoomSummary[];
  roomsLoading: boolean;
  roomsError: string;
  onLoadRooms(): void;
  onOpenRoom(roomId: string): void;
  onNavigate(view: DesktopMainView): void;
};

const shortcuts = [
  ['discover', CompassIcon, 'Discover', 'Browse movies and TV'],
  ['media-library', FolderVideoIcon, 'Media library', 'Manage private videos'],
  ['friends', UserGroupIcon, 'Friends', 'Find people by username'],
] as const;

export function DesktopHome({ apiOrigin, rooms, roomsLoading, roomsError, onLoadRooms, onOpenRoom, onNavigate }: DesktopHomeProps) {
  const previewRooms = rooms.slice(0, 4);
  return (
    <section className="desktop-home" aria-labelledby="desktop-home-title">
      <header className="desktop-home-hero">
        <h1 id="desktop-home-title" className="desktop-home-title">Home</h1>
        <div className="desktop-home-actions">
          <button className="primary-button" type="button" onClick={() => onNavigate('rooms')}>
            <HugeiconsIcon icon={PlusSignIcon} size={18} aria-hidden /> Create or join a room
          </button>
        </div>
      </header>

      <section className="desktop-home-rooms" aria-labelledby="desktop-home-rooms-title">
        <div className="desktop-home-section-heading">
          <h2 id="desktop-home-rooms-title">Your rooms <span>{rooms.length}</span></h2>
          <div className="desktop-home-room-tools">
            <button className="icon-button" type="button" onClick={onLoadRooms} disabled={roomsLoading} aria-label="Refresh rooms" title="Refresh rooms">
              <HugeiconsIcon icon={Refresh01Icon} size={18} aria-hidden />
            </button>
            <button className="text-button" type="button" onClick={() => onNavigate('rooms')}>
              All rooms <HugeiconsIcon icon={ArrowRight01Icon} size={16} aria-hidden />
            </button>
          </div>
        </div>
        {roomsError && (
          <div className="desktop-home-room-error" role="alert">
            <p>{roomsError}</p>
            <button className="text-button" type="button" onClick={onLoadRooms} disabled={roomsLoading}>Try again</button>
          </div>
        )}
        {roomsLoading && rooms.length === 0 ? <p className="desktop-home-state" role="status">Loading rooms…</p> : rooms.length > 0 ? (
          <div className="desktop-home-room-list">
            {previewRooms.map((room) => (
              <button className="desktop-home-room" type="button" key={room.id} onClick={() => onOpenRoom(room.id)}>
                <span className="desktop-home-room-avatar" aria-hidden="true"><HugeiconsIcon icon={MeetingRoomIcon} size={23} /></span>
                <span className="desktop-home-room-copy">
                  <strong>{room.name}</strong>
                  <small>{room.memberCount} of {room.maxMembers} members</small>
                </span>
                <HugeiconsIcon icon={ArrowRight01Icon} size={18} aria-hidden />
              </button>
            ))}
          </div>
        ) : !roomsError ? (
          <div className="desktop-home-empty-rooms">
            <HugeiconsIcon icon={MeetingRoomIcon} size={24} aria-hidden />
            <div><h3>No rooms yet</h3><p>Create a room or join with an invite.</p></div>
            <button className="secondary-button" type="button" onClick={() => onNavigate('rooms')}>Open rooms</button>
          </div>
        ) : null}
      </section>

      <div className="desktop-home-grid">
        <DesktopHomeRecentHistory onOpenHistory={() => onNavigate('history')} />
        <DesktopHomeOnlineFriends onOpenFriends={() => onNavigate('friends')} />
      </div>
      <section aria-labelledby="desktop-home-shortcuts-title">
        <h2 id="desktop-home-shortcuts-title">Quick access</h2>
        <div className="desktop-home-shortcuts">
          {shortcuts.map(([view, icon, label, detail]) => (
            <button key={view} type="button" onClick={() => onNavigate(view)}>
              <HugeiconsIcon icon={icon} size={24} aria-hidden />
              <span><strong>{label}</strong><small>{detail}</small></span>
              <HugeiconsIcon icon={ArrowRight01Icon} size={18} aria-hidden />
            </button>
          ))}
        </div>
      </section>
      <DesktopHomeServiceHealth apiOrigin={apiOrigin} />
    </section>
  );
}

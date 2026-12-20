import type { DesktopMainView, DesktopUser, RoomSummary } from './desktop-contracts';
import { DesktopHomeOnlineFriends } from './DesktopHomeOnlineFriends';
import { DesktopHomeRecentHistory } from './DesktopHomeRecentHistory';
import { DesktopHomeServiceHealth } from './DesktopHomeServiceHealth';

type DesktopHomeProps = {
  user: DesktopUser;
  apiOrigin: string;
  rooms: RoomSummary[];
  roomsLoading: boolean;
  roomsError: string;
  onLoadRooms(): void;
  onOpenRoom(roomId: string): void;
  onNavigate(view: DesktopMainView): void;
};

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => Array.from(word)[0]?.toUpperCase() ?? '').join('') || 'W';
}

export function DesktopHome({
  user,
  apiOrigin,
  rooms,
  roomsLoading,
  roomsError,
  onLoadRooms,
  onOpenRoom,
  onNavigate,
}: DesktopHomeProps) {
  const previewRooms = rooms.slice(0, 4);

  return (
    <section className="desktop-home" aria-labelledby="desktop-home-title">
      <header className="desktop-home-hero">
        <div className="desktop-home-hero-copy">
          <p className="eyebrow">Your watch space</p>
          <h1 id="desktop-home-title" className="desktop-home-title">Welcome back, {user.profile.displayName}</h1>
          <p className="desktop-home-intro">Pick a room, find something new, and make your next watch a shared one.</p>
        </div>
        <div className="desktop-home-actions" role="group" aria-label="Quick actions">
          <button className="primary-button desktop-home-action-primary" type="button" onClick={() => onNavigate('rooms')}>
            <span aria-hidden="true">＋</span> Create or join a room
          </button>
          <button className="secondary-button desktop-home-action-secondary" type="button" onClick={() => onNavigate('discover')}>
            Browse movies and TV <span aria-hidden="true">↗</span>
          </button>
        </div>
        <span className="desktop-home-hero-mark" aria-hidden="true">{initials(user.profile.displayName)}</span>
      </header>

      <div className="desktop-home-grid">
        <section className="desktop-home-rooms" aria-labelledby="desktop-home-rooms-title">
          <div className="desktop-home-section-heading">
            <div>
              <p className="eyebrow">Ready when you are</p>
              <h2 id="desktop-home-rooms-title">Your rooms <span>{rooms.length}</span></h2>
            </div>
            <div className="desktop-home-room-tools">
              <button className="secondary-button desktop-home-refresh" type="button" onClick={onLoadRooms} disabled={roomsLoading}>
                <span aria-hidden="true">↻</span> {roomsLoading ? 'Refreshing…' : 'Refresh'}
              </button>
              <button className="text-button desktop-home-view-all" type="button" onClick={() => onNavigate('rooms')}>All rooms <span aria-hidden="true">→</span></button>
            </div>
          </div>

          {roomsError && (
            <div className="desktop-home-room-error" role="alert">
              <p>{roomsError}</p>
              <button className="text-button" type="button" onClick={onLoadRooms} disabled={roomsLoading}>Try again</button>
            </div>
          )}

          {roomsLoading && rooms.length === 0 ? (
            <p className="desktop-home-state" role="status">Loading your rooms…</p>
          ) : rooms.length > 0 ? (
            <div className="desktop-home-room-list">
              {previewRooms.map((room) => (
                <button className="desktop-home-room" type="button" key={room.id} onClick={() => onOpenRoom(room.id)}>
                  <span className="desktop-home-room-avatar" aria-hidden="true">{initials(room.name)}</span>
                  <span className="desktop-home-room-copy">
                    <strong>{room.name}</strong>
                    <small>{room.memberCount} of {room.maxMembers} in the room</small>
                  </span>
                  <span className="desktop-home-room-arrow" aria-hidden="true">→</span>
                </button>
              ))}
            </div>
          ) : roomsLoading ? null : roomsError ? null : (
            <div className="desktop-home-empty-rooms">
              <span className="desktop-home-empty-symbol" aria-hidden="true">◌</span>
              <div>
                <h3>Your first room is waiting</h3>
                <p>Create a private space or join a room with an invite.</p>
              </div>
              <button className="secondary-button" type="button" onClick={() => onNavigate('rooms')}>Open rooms</button>
            </div>
          )}

          {rooms.length > previewRooms.length && (
            <button className="desktop-home-more-rooms" type="button" onClick={() => onNavigate('rooms')}>
              See all {rooms.length} rooms <span aria-hidden="true">→</span>
            </button>
          )}
        </section>

        <aside className="desktop-home-aside" aria-label="Account and activity">
          <DesktopHomeServiceHealth apiOrigin={apiOrigin} />
          <DesktopHomeOnlineFriends onOpenFriends={() => onNavigate('friends')} />
          <DesktopHomeRecentHistory onOpenHistory={() => onNavigate('history')} />
        </aside>
      </div>
    </section>
  );
}

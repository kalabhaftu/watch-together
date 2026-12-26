import { HugeiconsIcon } from '@hugeicons/react';
import {
  Bookmark01Icon, Cancel01Icon, CompassIcon, FolderVideoIcon, Home01Icon, MeetingRoomIcon,
  Message01Icon, Refresh01Icon, Settings01Icon, SidebarLeft01Icon, TimeQuarterIcon, UserGroupIcon,
} from '@hugeicons/core-free-icons';
import type { ComponentProps } from 'react';
import type { DesktopMainView } from './desktop-contracts';
import type { DesktopRooms } from './DesktopRooms';
import { DesktopNotificationNavItem } from './DesktopNotificationNavItem';

const groups = [
  { label: 'Browse', items: [
    { id: 'home', label: 'Home', icon: Home01Icon },
    { id: 'discover', label: 'Discover', icon: CompassIcon },
    { id: 'rooms', label: 'Rooms', icon: MeetingRoomIcon },
  ] },
  { label: 'Community', items: [
    { id: 'friends', label: 'Friends', icon: UserGroupIcon },
    { id: 'messages', label: 'Messages', icon: Message01Icon },
  ] },
  { label: 'Your library', items: [
    { id: 'media-library', label: 'Media library', icon: FolderVideoIcon },
    { id: 'watchlist', label: 'Watchlist', icon: Bookmark01Icon },
    { id: 'history', label: 'History', icon: TimeQuarterIcon },
    { id: 'account', label: 'Settings', icon: Settings01Icon },
  ] },
] as const satisfies ReadonlyArray<{ label: string; items: ReadonlyArray<{ id: DesktopMainView; label: string; icon: typeof Home01Icon }> }>;

type NavigationProps = {
  view: DesktopMainView;
  rooms: Omit<ComponentProps<typeof DesktopRooms>, 'playbackSettings'>;
  collapsed: boolean;
  onCollapse(): void;
  onClose(): void;
  onHome(): void;
  onNavigate(view: DesktopMainView): void;
  onOpenRoom(id: string): void;
  getInitials(value: string): string;
};

export function DesktopNavigation({ view, rooms, collapsed, onCollapse, onClose, onHome, onNavigate, onOpenRoom, getInitials }: NavigationProps) {
  return (
    <aside className="sidebar" aria-label="Main navigation">
      <div className="desktop-sidebar-heading">
        <button className="brand" onClick={onHome} type="button" aria-label="Watch home">
          <img className="brand-mark" src="/mark.svg" alt="" width="30" height="30" />
          <span className="desktop-nav-label">watch</span>
        </button>
        <button className="icon-button desktop-collapse" type="button" onClick={onCollapse} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} title={collapsed ? 'Expand navigation' : 'Collapse navigation'}>
          <HugeiconsIcon icon={SidebarLeft01Icon} size={20} aria-hidden />
        </button>
        <button id="desktop-navigation-close" className="icon-button desktop-nav-close" type="button" onClick={onClose} aria-label="Close navigation">
          <HugeiconsIcon icon={Cancel01Icon} size={20} aria-hidden />
        </button>
      </div>
      <nav className="desktop-nav-scroll" aria-label="Workspace">
        {groups.map((group) => (
          <div className="desktop-nav-group" key={group.label}>
            <p className="nav-label desktop-nav-label">{group.label}</p>
            <div className="navigation">
              {group.items.map(({ id, label, icon }) => (
                <button key={id} aria-current={view === id ? 'page' : undefined} aria-label={label} title={label}
                  className={`nav-item${view === id ? ' nav-item-active' : ''}`} onClick={() => onNavigate(id)} type="button">
                  <HugeiconsIcon icon={icon} size={21} aria-hidden />
                  <span className="desktop-nav-label">{label}</span>
                </button>
              ))}
              {group.label === 'Community' && <DesktopNotificationNavItem active={view === 'notifications'} onClick={() => onNavigate('notifications')} />}
            </div>
          </div>
        ))}
        {view === 'rooms' && (
          <section className="room-nav-section desktop-nav-label" aria-labelledby="room-nav-title">
            <div className="room-nav-heading">
              <p id="room-nav-title" className="nav-label">Your rooms</p>
              <button className="icon-button" aria-label="Refresh room list" title="Refresh room list" type="button" onClick={rooms.onLoadRooms} disabled={rooms.roomsLoading}>
                <HugeiconsIcon icon={Refresh01Icon} size={18} aria-hidden />
              </button>
            </div>
            {rooms.roomsLoading ? <p className="sidebar-muted" role="status">Loading rooms…</p> : rooms.rooms.length ? (
              <div className="room-nav-list">
                {rooms.rooms.map((room) => (
                  <button className={`room-nav-item${rooms.selectedRoom?.id === room.id ? ' room-nav-item-active' : ''}`} type="button" key={room.id} onClick={() => onOpenRoom(room.id)} aria-current={rooms.selectedRoom?.id === room.id ? 'page' : undefined}>
                    <span className="room-nav-symbol" aria-hidden="true">{getInitials(room.name)}</span>
                    <span className="room-nav-name">{room.name}</span>
                    <span className="room-nav-count" aria-label={`${room.memberCount} of ${room.maxMembers} members`}>{room.memberCount}/{room.maxMembers}</span>
                  </button>
                ))}
              </div>
            ) : <p className="sidebar-muted">No rooms yet</p>}
          </section>
        )}
      </nav>
    </aside>
  );
}

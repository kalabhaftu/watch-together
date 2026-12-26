import { lazy, Suspense, useState } from 'react';
import { ArrowLeft01Icon, InformationCircleIcon, Message01Icon, Settings02Icon, UserGroupIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { DesktopRoomsProps } from './DesktopRooms';
import type { RoomDetail } from './desktop-contracts';
import { DesktopRoomMembers } from './DesktopRoomMembers';
import { DesktopRoomOptions } from './DesktopRoomOptions';
import { DesktopRoomActivityPanel } from './DesktopRoomActivityPanel';
import { DesktopRoomScreenings } from './DesktopRoomScreenings';
import { DesktopWatchlist } from './DesktopWatchlist';
import { RoomChat } from './RoomChat';
import './styles/room-workspace.css';

const DesktopPlayback = lazy(() => import('./DesktopPlayback').then(({ DesktopPlayback }) => ({ default: DesktopPlayback })));
const DesktopRoomVoice = lazy(() => import('./DesktopRoomVoice').then(({ DesktopRoomVoice }) => ({ default: DesktopRoomVoice })));

type RoomPanel = 'chat' | 'people' | 'room' | 'settings';
const panels = [
  { id: 'chat', label: 'Chat', icon: Message01Icon },
  { id: 'people', label: 'People', icon: UserGroupIcon },
  { id: 'room', label: 'Room', icon: InformationCircleIcon },
  { id: 'settings', label: 'Settings', icon: Settings02Icon },
] as const;

export function DesktopRoomWorkspace(props: DesktopRoomsProps & { selectedRoom: RoomDetail }) {
  const {
    selectedRoom: room, playbackSettings, userId, getInitials, action, roomLoading,
    onBackToRooms, onOpenRoom, onLeaveRoom, onRemoveRoomMember, onBanRoomMember,
  } = props;
  const [panel, setPanel] = useState<RoomPanel>('chat');
  return (
    <section className="desktop-room-workspace" aria-labelledby="room-title">
      <header className="desktop-room-header">
        <button className="desktop-room-back icon-button" type="button" onClick={onBackToRooms} aria-label="Back to rooms" title="Back to rooms">
          <HugeiconsIcon icon={ArrowLeft01Icon} size={21} aria-hidden />
        </button>
        <div className="desktop-room-header-copy">
          <h1 id="room-title">{room.name}</h1>
          <p>{room.memberCount}/{room.maxMembers} members · {room.role === 'owner' ? 'Owner' : 'Member'}</p>
        </div>
        <div className="desktop-room-header-actions">
          <button className="secondary-button" type="button" onClick={() => onOpenRoom(room.id)} disabled={roomLoading}>
            {roomLoading ? 'Refreshing…' : 'Refresh'}
          </button>
          {room.role === 'member' && <button className="quiet-danger-button" type="button" onClick={onLeaveRoom} disabled={action === 'leave-room'}>
            {action === 'leave-room' ? 'Leaving…' : 'Leave room'}
          </button>}
        </div>
      </header>
      <div className="desktop-room-layout">
        <div className="desktop-room-stage">
          <Suspense fallback={<p className="desktop-room-loading" role="status">Loading player…</p>}>
            <DesktopPlayback roomId={room.id} role={room.role} accountId={userId} playbackSettings={playbackSettings} />
          </Suspense>
          <Suspense fallback={<p className="desktop-room-loading" role="status">Loading call controls…</p>}>
            <DesktopRoomVoice roomId={room.id} accountId={userId} accountQualityMode={playbackSettings.dataSaverMode} accountQualityLoading={playbackSettings.loading} />
          </Suspense>
        </div>
        <aside className="desktop-room-panel" aria-label="Room panel">
          <nav className="desktop-room-panel-nav" aria-label="Room panels">
            {panels.map(({ id, label, icon }) => (
              <button key={id} type="button" aria-pressed={panel === id} onClick={() => setPanel(id)}>
                <HugeiconsIcon icon={icon} size={19} aria-hidden /><span>{label}</span>
              </button>
            ))}
          </nav>
          <div className="desktop-room-panel-body" hidden={panel !== 'chat'}>
            <RoomChat roomId={room.id} accountId={userId} ownerId={room.ownerId} />
          </div>
          <div className="desktop-room-panel-body" hidden={panel !== 'people'}>
            <DesktopRoomMembers room={room} viewerId={userId} getInitials={getInitials}
              moderationPending={action === 'remove-room-member' || action === 'ban-room-member'}
              onRemoveMember={onRemoveRoomMember} onBanMember={onBanRoomMember} />
          </div>
          <div className="desktop-room-panel-body desktop-room-panel-stack" hidden={panel !== 'room'}>
            <article className="room-info-card">
              <h2>Room details</h2>
              {room.description && <p className="room-description">{room.description}</p>}
              <dl className="compact-details">
                <div><dt>Your role</dt><dd>{room.role === 'owner' ? 'Owner' : 'Member'}</dd></div>
                <div><dt>Access</dt><dd>{room.passwordProtected ? 'Password protected' : 'Private to room members'}</dd></div>
              </dl>
            </article>
            <DesktopRoomScreenings roomId={room.id} owner={room.role === 'owner'} />
            <DesktopWatchlist roomId={room.id} role={room.role} userId={userId} />
            <DesktopRoomActivityPanel roomId={room.id} />
          </div>
          <div className="desktop-room-panel-body desktop-room-panel-stack" hidden={panel !== 'settings'}>
            <DesktopRoomOptions {...props} selectedRoom={room} />
          </div>
        </aside>
      </div>
    </section>
  );
}

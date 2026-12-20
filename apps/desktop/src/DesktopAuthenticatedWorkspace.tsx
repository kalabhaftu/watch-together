import { lazy, Suspense, type ComponentProps, type FormEvent } from 'react';
import type { ApiStatus, DesktopAction, DesktopMainView, DesktopUser } from './desktop-contracts';
import type { DesktopAccountSettings as DesktopAccountSettingsComponent } from './DesktopAccountSettings';
import { DesktopCommandPalette } from './DesktopCommandPalette';
import { DesktopNotificationNavItem } from './DesktopNotificationNavItem';
import { useDesktopPlaybackSettings } from './useDesktopPlaybackSettings';
import { DesktopRooms } from './DesktopRooms';
import { DesktopProfileAvatar } from './DesktopProfileAvatar';
import { DesktopHome } from './DesktopHome';

const DesktopMessages = lazy(() =>
  import('./DesktopMessages').then(({ DesktopMessages: Component }) => ({ default: Component })),
);
const DesktopFriends = lazy(() =>
  import('./DesktopFriends').then(({ DesktopFriends: Component }) => ({ default: Component })),
);
const DesktopNotifications = lazy(() =>
  import('./DesktopNotifications').then(({ DesktopNotifications: Component }) => ({ default: Component })),
);
const DesktopPersonalWatchlist = lazy(() =>
  import('./DesktopPersonalWatchlist').then(({ DesktopPersonalWatchlist: Component }) => ({ default: Component })),
);
const DesktopDiscovery = lazy(() =>
  import('./DesktopDiscovery').then(({ DesktopDiscovery: Component }) => ({ default: Component })),
);
const DesktopWatchHistory = lazy(() =>
  import('./DesktopWatchHistory').then(({ DesktopWatchHistory: Component }) => ({ default: Component })),
);
const DesktopMediaLibrary = lazy(() =>
  import('./DesktopMediaLibrary').then(({ DesktopMediaLibrary: Component }) => ({ default: Component })),
);
const DesktopAccountSettings = lazy(() =>
  import('./DesktopAccountSettings').then(({ DesktopAccountSettings: Component }) => ({ default: Component })),
);
const DesktopPlaybackSettings = lazy(() =>
  import('./DesktopPlaybackSettings').then(({ DesktopPlaybackSettings: Component }) => ({ default: Component })),
);

export type { DesktopMainView } from './desktop-contracts';

type ApiConnectionSettings = {
  status: ApiStatus;
  origin: string;
  originDraft: string;
  message: string;
  onOriginDraftChange(value: string): void;
  onApply(event: FormEvent<HTMLFormElement>): void;
};

type DesktopAuthenticatedWorkspaceProps = {
  user: DesktopUser;
  view: DesktopMainView;
  action: DesktopAction;
  error: string;
  notice: string;
  rooms: Omit<ComponentProps<typeof DesktopRooms>, 'playbackSettings'>;
  accountSettings: ComponentProps<typeof DesktopAccountSettingsComponent>;
  apiConnection: ApiConnectionSettings;
  getInitials(value: string): string;
  onHome(): void;
  onNavigate(view: DesktopMainView): void;
  onSignOut(): void;
};

export function DesktopAuthenticatedWorkspace({
  user,
  view,
  action,
  error,
  notice,
  rooms,
  accountSettings,
  apiConnection,
  getInitials,
  onHome,
  onNavigate,
  onSignOut,
}: DesktopAuthenticatedWorkspaceProps) {
  const playbackSettings = useDesktopPlaybackSettings({ apiOrigin: apiConnection.origin, userId: user.id });

  return (
    <div className="desktop-shell">
      <aside className="sidebar" aria-label="Main navigation">
        <button className="brand" onClick={onHome} type="button" aria-label="Watch home">
          <img className="brand-mark" src="/mark.svg" alt="" width="30" height="30" />
          <span>Watch</span>
        </button>

        <DesktopCommandPalette onNavigate={onNavigate} />

        <p className="nav-label">Workspace</p>
        <nav className="navigation" aria-label="Workspace">
          <button aria-current={view === 'home' ? 'page' : undefined} className={`nav-item${view === 'home' ? ' nav-item-active' : ''}`} onClick={() => onNavigate('home')} type="button">
            <span className="nav-indicator" aria-hidden="true" />Home
          </button>
          <button aria-current={view === 'rooms' ? 'page' : undefined} className={`nav-item${view === 'rooms' ? ' nav-item-active' : ''}`} onClick={() => onNavigate('rooms')} type="button">
            <span className="nav-indicator" aria-hidden="true" />Rooms
          </button>
          <button aria-current={view === 'friends' ? 'page' : undefined} className={`nav-item${view === 'friends' ? ' nav-item-active' : ''}`} onClick={() => onNavigate('friends')} type="button">
            <span className="nav-indicator" aria-hidden="true" />Friends
          </button>
          <DesktopNotificationNavItem active={view === 'notifications'} onClick={() => onNavigate('notifications')} />
          <button aria-current={view === 'watchlist' ? 'page' : undefined} className={`nav-item${view === 'watchlist' ? ' nav-item-active' : ''}`} onClick={() => onNavigate('watchlist')} type="button">
            <span className="nav-indicator" aria-hidden="true" />My watchlist
          </button>
          <button aria-current={view === 'discover' ? 'page' : undefined} className={`nav-item${view === 'discover' ? ' nav-item-active' : ''}`} onClick={() => onNavigate('discover')} type="button">
            <span className="nav-indicator" aria-hidden="true" />Discover
          </button>
          <button aria-current={view === 'history' ? 'page' : undefined} className={`nav-item${view === 'history' ? ' nav-item-active' : ''}`} onClick={() => onNavigate('history')} type="button">
            <span className="nav-indicator" aria-hidden="true" />History
          </button>
          <button aria-current={view === 'media-library' ? 'page' : undefined} className={`nav-item${view === 'media-library' ? ' nav-item-active' : ''}`} onClick={() => onNavigate('media-library')} type="button">
            <span className="nav-indicator" aria-hidden="true" />Media library
          </button>
          <button aria-current={view === 'messages' ? 'page' : undefined} className={`nav-item${view === 'messages' ? ' nav-item-active' : ''}`} onClick={() => onNavigate('messages')} type="button">
            <span className="nav-indicator" aria-hidden="true" />Messages
          </button>
          <button aria-current={view === 'account' ? 'page' : undefined} className={`nav-item${view === 'account' ? ' nav-item-active' : ''}`} onClick={() => onNavigate('account')} type="button">
            <span className="nav-indicator" aria-hidden="true" />Account
          </button>
        </nav>

        {view === 'rooms' && (
          <section className="room-nav-section" aria-labelledby="room-nav-title">
            <div className="room-nav-heading">
              <p id="room-nav-title" className="nav-label">Your rooms</p>
              <button className="icon-button" aria-label="Refresh room list" title="Refresh room list" type="button" onClick={rooms.onLoadRooms} disabled={rooms.roomsLoading}>
                <span aria-hidden="true">↻</span>
              </button>
            </div>
            {rooms.roomsLoading ? <p className="sidebar-muted" role="status">Loading rooms…</p> : rooms.rooms.length > 0 ? (
              <div className="room-nav-list">
                {rooms.rooms.map((room) => (
                  <button className={`room-nav-item${rooms.selectedRoom?.id === room.id ? ' room-nav-item-active' : ''}`} type="button" key={room.id} onClick={() => rooms.onOpenRoom(room.id)} aria-current={rooms.selectedRoom?.id === room.id ? 'page' : undefined}>
                    <span className="room-nav-symbol" aria-hidden="true">{getInitials(room.name)}</span>
                    <span className="room-nav-name">{room.name}</span>
                    <span className="room-nav-count" aria-label={`${room.memberCount} of ${room.maxMembers} members`}>{room.memberCount}/{room.maxMembers}</span>
                  </button>
                ))}
              </div>
            ) : <p className="sidebar-muted">No rooms yet</p>}
          </section>
        )}

        <div className="sidebar-account">
          <DesktopProfileAvatar viewerId={user.id} targetId={user.id} initials={getInitials(user.profile.displayName)} className="avatar" />
          <span className="sidebar-account-copy"><strong>{user.profile.displayName}</strong><small>@{user.profile.username}</small></span>
          <button className="icon-button signout-button" type="button" onClick={onSignOut} disabled={action === 'logout'} aria-label="Sign out" title="Sign out">↗</button>
        </div>
      </aside>

      <main className="main-content">
        <header className="page-header">
          <div>
            <p className="eyebrow">Watch for Windows</p>
            <p className="header-context">Private rooms and shared stories</p>
          </div>
          <span className="version-chip">Early development</span>
        </header>

        <section className="content-column" aria-live="off">
          {error && <p className="alert alert-error page-alert" role="alert">{error}</p>}
          {notice && <p className="alert alert-success page-alert" role="status">{notice}</p>}

          {view === 'home' ? (
            <DesktopHome
              user={user}
              apiOrigin={apiConnection.origin}
              rooms={rooms.rooms}
              roomsLoading={rooms.roomsLoading}
              roomsError={rooms.roomsError}
              onLoadRooms={rooms.onLoadRooms}
              onOpenRoom={(roomId) => { onNavigate('rooms'); rooms.onOpenRoom(roomId); }}
              onNavigate={onNavigate}
            />
          ) : view === 'friends' ? (
            <section aria-labelledby="friends-page-title">
              <div className="section-heading">
                <div><p className="eyebrow">Your social circle</p><h1 id="friends-page-title" className="section-title">Friends</h1></div>
              </div>
              <Suspense fallback={<p className="section-description" role="status">Loading friends…</p>}>
                <DesktopFriends accountId={user.id} />
              </Suspense>
            </section>
          ) : view === 'notifications' ? (
            <section aria-labelledby="notifications-page-title">
              <div className="section-heading">
                <div><p className="eyebrow">Stay in the loop</p><h1 id="notifications-page-title" className="section-title">Notifications</h1></div>
              </div>
              <Suspense fallback={<p className="section-description" role="status">Loading notifications…</p>}>
                <DesktopNotifications
                  onOpenFriends={() => onNavigate('friends')}
                  onOpenMessages={() => onNavigate('messages')}
                  onOpenRoom={(roomId) => rooms.onOpenRoom(roomId)}
                  onOpenRoomInvitations={() => { rooms.onBackToRooms(); onNavigate('rooms'); }}
                />
              </Suspense>
            </section>
          ) : view === 'watchlist' ? (
            <section aria-labelledby="personal-watchlist-page-title">
              <div className="section-heading">
                <div><p className="eyebrow">Your saved media</p><h1 id="personal-watchlist-page-title" className="section-title">Personal watchlist</h1></div>
              </div>
              <Suspense fallback={<p className="section-description" role="status">Loading watchlist…</p>}>
                <DesktopPersonalWatchlist />
              </Suspense>
            </section>
          ) : view === 'discover' ? (
            <section aria-labelledby="desktop-discovery-title">
              <div className="section-heading">
                <div><p className="eyebrow">Movies and television</p><h1 id="desktop-discovery-title" className="section-title">Discover</h1></div>
              </div>
              <Suspense fallback={<p className="section-description" role="status">Loading discovery…</p>}>
                <DesktopDiscovery selectedRoom={rooms.selectedRoom} onOpenRooms={() => onNavigate('rooms')} />
              </Suspense>
            </section>
          ) : view === 'history' ? (
            <section aria-labelledby="watch-history-page-title">
              <div className="section-heading">
                <div><p className="eyebrow">Your recent media</p><h1 id="watch-history-page-title" className="section-title">History</h1></div>
              </div>
              <Suspense fallback={<p className="section-description" role="status">Loading history…</p>}>
                <DesktopWatchHistory />
              </Suspense>
            </section>
          ) : view === 'media-library' ? (
            <section aria-labelledby="media-library-page-title">
              <div className="section-heading">
                <div><p className="eyebrow">Your stored videos</p><h1 id="media-library-page-title" className="section-title">Media library</h1></div>
              </div>
              <Suspense fallback={<p className="section-description" role="status">Loading media library…</p>}>
                <DesktopMediaLibrary key={user.id} accountId={user.id} />
              </Suspense>
            </section>
          ) : view === 'messages' ? (
            <section aria-labelledby="messages-title">
              <div className="section-heading">
                <div><p className="eyebrow">Stay in touch</p><h1 id="messages-title" className="section-title">Messages</h1></div>
              </div>
              <Suspense fallback={<p className="section-description" role="status">Loading messages…</p>}>
                <DesktopMessages accountId={user.id} />
              </Suspense>
            </section>
          ) : view === 'account' ? (
            <section aria-labelledby="account-title">
              <div className="section-heading">
                <div><p className="eyebrow">Your Watch profile</p><h1 id="account-title" className="section-title">Account</h1></div>
              </div>
              <article className="profile-card">
                <Suspense fallback={<p className="section-description" role="status">Loading account settings…</p>}>
                  <DesktopAccountSettings {...accountSettings} />
                  <DesktopPlaybackSettings settings={playbackSettings} />
                </Suspense>
                <section className="account-api-settings" aria-labelledby="account-api-title">
                  <div className="api-setup-heading">
                    <div><p className="eyebrow">Service address</p><h3 id="account-api-title">Shared API</h3></div>
                    <span className={`api-status api-status-${apiConnection.status}`}><span aria-hidden="true" />{apiConnection.status === 'ready' ? 'Ready' : apiConnection.status === 'checking' ? 'Checking' : apiConnection.status === 'unavailable' ? 'Unavailable' : 'Set up'}</span>
                  </div>
                  <form className="api-form" onSubmit={apiConnection.onApply}>
                    <label className="field-label" htmlFor="account-api-origin">API origin</label>
                    <div className="api-input-row">
                      <input id="account-api-origin" type="url" inputMode="url" placeholder={import.meta.env.DEV ? 'http://127.0.0.1:3001' : 'https://api.example.com'} required value={apiConnection.originDraft} onChange={(event) => apiConnection.onOriginDraftChange(event.target.value)} />
                      <button className="secondary-button" type="submit" disabled={action === 'configure-api'}>{action === 'configure-api' ? 'Checking…' : 'Apply and check'}</button>
                    </div>
                    <p className="api-hint">{import.meta.env.DEV ? 'Local HTTP is allowed for development. Use HTTPS for deployed APIs.' : 'The desktop client requires an HTTPS API origin.'}</p>
                  </form>
                  {apiConnection.message && <p className={`api-message${apiConnection.status === 'unavailable' ? ' api-message-error' : ''}`} role="status">{apiConnection.message}</p>}
                </section>
                <button className="secondary-button account-signout" type="button" onClick={onSignOut} disabled={action === 'logout'}>
                  {action === 'logout' ? 'Signing out…' : 'Sign out'}
                </button>
              </article>
            </section>
          ) : (
            <DesktopRooms {...rooms} playbackSettings={playbackSettings} />
          )}
        </section>
      </main>
    </div>
  );
}

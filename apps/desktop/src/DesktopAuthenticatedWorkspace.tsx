import { lazy, Suspense, useEffect, useState, type ComponentProps, type FormEvent } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Menu01Icon, Cancel01Icon } from '@hugeicons/core-free-icons';
import type { ApiStatus, DesktopAction, DesktopMainView, DesktopUser } from './desktop-contracts';
import type { DesktopAccountSettings as DesktopAccountSettingsComponent } from './DesktopAccountSettings';
import { DesktopCommandPalette } from './DesktopCommandPalette';
import { DesktopNavigation } from './DesktopNavigation';
import { useDesktopPlaybackSettings } from './useDesktopPlaybackSettings';
import { useDesktopNativeNotifications } from './useDesktopNativeNotifications';
import { DesktopRooms } from './DesktopRooms';
import { DesktopProfileAvatar } from './DesktopProfileAvatar';
import { DesktopHome } from './DesktopHome';
import { DesktopProductTour, DesktopTourSettings } from './DesktopProductTour';
import { lastDesktopTourRoom, requestDesktopTour, type DesktopTourKind } from './desktop-product-tour-storage';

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
  const nativeNotifications = useDesktopNativeNotifications(apiConnection.origin, user.isGuest ? null : user.id);
  const [catalogRoomName, setCatalogRoomName] = useState<string | null>(null);

  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 1050px)').matches);
  const [navigationOpen, setNavigationOpen] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1050px)');
    const update = () => { setCollapsed(media.matches); setNavigationOpen(false); };
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!navigationOpen) return;
    const toggle = document.querySelector<HTMLButtonElement>('.desktop-mobile-toggle');
    const sidebar = document.querySelector<HTMLElement>('.desktop-shell .sidebar');
    document.getElementById('desktop-navigation-close')?.focus();
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNavigationOpen(false);
      if (event.key !== 'Tab' || !sidebar) return;
      const items = [...sidebar.querySelectorAll<HTMLElement>('button:not(:disabled)')].filter((item) => item.getClientRects().length > 0);
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', close);
    return () => { window.removeEventListener('keydown', close); toggle?.focus(); };
  }, [navigationOpen]);
  const navigate = (next: DesktopMainView) => { setNavigationOpen(false); onNavigate(next); };
  const replayTour = (kind: DesktopTourKind) => {
    requestDesktopTour(user.id, kind);
    if (kind === 'home') { navigate('home'); return; }
    const roomId = lastDesktopTourRoom(user.id);
    navigate('rooms');
    if (roomId) rooms.onOpenRoom(roomId);
  };


  return (
    <div className="desktop-shell" data-collapsed={collapsed} data-nav-open={navigationOpen}>
      {navigationOpen && <button className="desktop-nav-backdrop" aria-label="Close navigation" tabIndex={-1} type="button" onClick={() => setNavigationOpen(false)} />}
      <DesktopNavigation view={view} rooms={rooms} collapsed={collapsed}
        onCollapse={() => setCollapsed(!collapsed)}
        onClose={() => setNavigationOpen(false)}
        onHome={() => { setNavigationOpen(false); onHome(); }}
        onNavigate={navigate} onOpenRoom={(id) => { setNavigationOpen(false); rooms.onOpenRoom(id); }}
        getInitials={getInitials} />
      <main className="main-content" inert={navigationOpen}>
        <header className="desktop-topbar">
          <button className="icon-button desktop-mobile-toggle" type="button" aria-label={navigationOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={navigationOpen} onClick={() => setNavigationOpen(!navigationOpen)}>
            <HugeiconsIcon icon={navigationOpen ? Cancel01Icon : Menu01Icon} size={22} aria-hidden />
          </button>
          <div className="desktop-topbar-spacer" />
          <DesktopCommandPalette onNavigate={navigate} />
          <button className="desktop-profile-link" type="button" onClick={() => navigate('account')} aria-label="Open account settings">
            <DesktopProfileAvatar viewerId={user.id} targetId={user.id} initials={getInitials(user.profile.displayName)} className="avatar" />
            <span>{user.profile.displayName}{user.isGuest ? ' · Guest' : ''}</span>
          </button>
        </header>
        <section className="content-column" data-view={view} aria-live="off">
          {error && <p className="alert alert-error page-alert" role="alert">{error}</p>}
          {notice && <p className="alert alert-success page-alert" role="status">{notice}</p>}

          {view === 'home' ? (
            <DesktopHome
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
                <h1 id="friends-page-title" className="section-title">Friends</h1>
              </div>
              <Suspense fallback={<p className="section-description" role="status">Loading friends…</p>}>
                <DesktopFriends accountId={user.id} />
              </Suspense>
            </section>
          ) : view === 'notifications' ? (
            <section aria-labelledby="notifications-page-title">
              <div className="section-heading">
                <h1 id="notifications-page-title" className="section-title">Notifications</h1>
              </div>
              <Suspense fallback={<p className="section-description" role="status">Loading notifications…</p>}>
                <DesktopNotifications
                  nativeNotifications={nativeNotifications}
                  onOpenFriends={() => onNavigate('friends')}
                  onOpenMessages={() => onNavigate('messages')}
                  onOpenRoom={(roomId) => rooms.onOpenRoom(roomId)}
                  onOpenRoomInvitations={() => { rooms.onBackToRooms(); onNavigate('rooms'); }}
                  onOpenMediaLibrary={() => onNavigate('media-library')}
                  onOpenAccount={() => onNavigate('account')}
                />
              </Suspense>
            </section>
          ) : view === 'watchlist' ? (
            <section aria-labelledby="personal-watchlist-page-title">
              <div className="section-heading">
                <h1 id="personal-watchlist-page-title" className="section-title">Personal watchlist</h1>
              </div>
              <Suspense fallback={<p className="section-description" role="status">Loading watchlist…</p>}>
                <DesktopPersonalWatchlist />
              </Suspense>
            </section>
          ) : view === 'discover' ? (
            <section aria-labelledby="desktop-discovery-title">
              <div className="section-heading">
                <h1 id="desktop-discovery-title" className="section-title">Discover</h1>
              </div>
              <Suspense fallback={<p className="section-description" role="status">Loading discovery…</p>}>
                <DesktopDiscovery selectedRoom={rooms.selectedRoom} onOpenRooms={() => onNavigate('rooms')}
                  onCreateRoom={(name) => {
                    setCatalogRoomName(name);
                    rooms.onBackToRooms();
                    navigate('rooms');
                  }} />
              </Suspense>
            </section>
          ) : view === 'history' ? (
            <section aria-labelledby="watch-history-page-title">
              <div className="section-heading">
                <h1 id="watch-history-page-title" className="section-title">History</h1>
              </div>
              <Suspense fallback={<p className="section-description" role="status">Loading history…</p>}>
                <DesktopWatchHistory />
              </Suspense>
            </section>
          ) : view === 'media-library' ? (
            <section aria-labelledby="media-library-page-title">
              <div className="section-heading">
                <h1 id="media-library-page-title" className="section-title">Media library</h1>
              </div>
              <Suspense fallback={<p className="section-description" role="status">Loading media library…</p>}>
                <DesktopMediaLibrary key={user.id} accountId={user.id} accountQualityMode={playbackSettings.dataSaverMode} />
              </Suspense>
            </section>
          ) : view === 'messages' ? (
            <section aria-labelledby="messages-title">
              <div className="section-heading">
                <h1 id="messages-title" className="section-title">Messages</h1>
              </div>
              <Suspense fallback={<p className="section-description" role="status">Loading messages…</p>}>
                <DesktopMessages accountId={user.id} />
              </Suspense>
            </section>
          ) : view === 'account' ? (
            <section aria-labelledby="account-title">
              <div className="section-heading">
                <h1 id="account-title" className="section-title">Account</h1>
              </div>
              <article className="profile-card">
                <DesktopTourSettings onReplay={replayTour} />
                <Suspense fallback={<p className="section-description" role="status">Loading account settings…</p>}>
                  <DesktopAccountSettings {...accountSettings} />
                  <DesktopPlaybackSettings settings={playbackSettings} />
                </Suspense>
                <section className="account-api-settings" aria-labelledby="account-api-title">
                  <div className="api-setup-heading">
                    <h3 id="account-api-title">Shared API</h3>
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
                {!user.isGuest && <button className="secondary-button account-signout" type="button" onClick={onSignOut} disabled={action === 'logout'}>
                  {action === 'logout' ? 'Signing out…' : 'Sign out'}
                </button>}
              </article>
            </section>
          ) : (
            <DesktopRooms {...rooms} playbackSettings={playbackSettings} catalogRoomName={catalogRoomName}
              onCatalogRoomNameUsed={() => setCatalogRoomName(null)} />
          )}
        </section>
      </main>
      {view === 'home' && <DesktopProductTour key={`${user.id}:home`} accountId={user.id} kind="home" />}
      {view === 'rooms' && rooms.selectedRoom && <DesktopProductTour key={`${user.id}:room:${rooms.selectedRoom.id}`}
        accountId={user.id} kind="room" roomId={rooms.selectedRoom.id} />}
    </div>
  );
}

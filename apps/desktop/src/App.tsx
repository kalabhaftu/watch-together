import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { DesktopAccountSettings } from './DesktopAccountSettings';
import { DesktopAuthScreen } from './DesktopAuthScreen';
import { DesktopMessages } from './DesktopMessages';
import { DesktopRooms } from './DesktopRooms';
import type { ApiStatus, AuthMode, DesktopAction } from './desktop-contracts';
import { useDesktopRooms } from './useDesktopRooms';

type User = {
  id: string;
  email: string;
  emailVerifiedAt: string | null;
  profile: {
    username: string;
    displayName: string;
    bio: string | null;
  };
};

type RegistrationResult = { message: string; verificationUrl?: string };
type MainView = 'rooms' | 'messages' | 'account';

const DEVELOPMENT_API_ORIGIN = import.meta.env.DEV ? 'http://127.0.0.1:3001' : '';

function readableError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Please try again.';
}

function getInitials(value: string): string {
  const words = value.trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => word[0]?.toUpperCase() ?? '').join('') || 'W';
}

type PresenceSettings = { showPresenceToFriends: boolean; customStatus: string | null };

function readPresenceSettings(value: unknown): PresenceSettings | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const response = value as Record<string, unknown>;
  if (Object.keys(response).length !== 1 || !('settings' in response)) return null;
  const settings = response.settings;
  if (typeof settings !== 'object' || settings === null || Array.isArray(settings)) return null;
  const setting = settings as Record<string, unknown>;
  const customStatus = setting.customStatus;
  if (
    Object.keys(setting).length !== 2 ||
    typeof setting.showPresenceToFriends !== 'boolean' ||
    (customStatus !== null && (
      typeof customStatus !== 'string' ||
      customStatus.length === 0 ||
      customStatus !== customStatus.trim() ||
      Array.from(customStatus).length > 80 ||
      /[\u0000-\u001f\u007f-\u009f]/u.test(customStatus)
    ))
  ) return null;
  return {
    showPresenceToFriends: setting.showPresenceToFriends as boolean,
    customStatus: customStatus as string | null,
  };
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [apiOrigin, setApiOrigin] = useState(DEVELOPMENT_API_ORIGIN);
  const [apiOriginDraft, setApiOriginDraft] = useState(DEVELOPMENT_API_ORIGIN);
  const [apiStatus, setApiStatus] = useState<ApiStatus>(DEVELOPMENT_API_ORIGIN ? 'checking' : 'unconfigured');
  const [apiMessage, setApiMessage] = useState('');
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authUsername, setAuthUsername] = useState('');
  const [authDisplayName, setAuthDisplayName] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [verificationUrl, setVerificationUrl] = useState('');
  const [action, setAction] = useState<DesktopAction>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [view, setView] = useState<MainView>('rooms');
  const [runtime, setRuntime] = useState('');
  const [profileUsername, setProfileUsername] = useState('');
  const [profileDisplayName, setProfileDisplayName] = useState('');
  const [showPresenceToFriends, setShowPresenceToFriends] = useState<boolean | null>(null);
  const [customStatus, setCustomStatus] = useState('');
  const [savedCustomStatus, setSavedCustomStatus] = useState<string | null>(null);
  const [customStatusMessage, setCustomStatusMessage] = useState('');
  const [presenceSettingsLoading, setPresenceSettingsLoading] = useState(false);
  const [presenceSettingsSaving, setPresenceSettingsSaving] = useState(false);
  const [presenceSettingsError, setPresenceSettingsError] = useState('');
  const [presenceSettingsReload, setPresenceSettingsReload] = useState(0);
  const bootstrapStarted = useRef(false);
  const presenceSettingsGeneration = useRef(0);

  const showRoomsView = useCallback(() => setView('rooms'), []);
  const {
    rooms: roomList,
    roomsLoading,
    roomsError,
    selectedRoom,
    roomLoading,
    roomName,
    inviteInput,
    createdInvite,
    copyState,
    setRoomName,
    setInviteInput,
    loadRooms,
    openRoom,
    createRoom,
    joinRoom,
    createInvite,
    copyInvite,
    leaveRoom,
    resetRooms,
    clearSelectedRoom,
    backToRooms,
  } = useDesktopRooms({
    userId: user?.id ?? null,
    setAction,
    setError,
    setNotice,
    showRoomsView,
    readableError,
  });

  const connectToApi = useCallback(async (value: string) => {
    const trimmed = value.trim().replace(/\/$/, '');
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new Error('Enter a valid API origin, such as https://api.example.com.');
    }
    const isLocalDevelopment = import.meta.env.DEV && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
    if (
      parsed.origin !== trimmed ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      !['http:', 'https:'].includes(parsed.protocol) ||
      (parsed.protocol !== 'https:' && !isLocalDevelopment)
    ) {
      throw new Error(import.meta.env.DEV
        ? 'Use an API origin without a path. HTTP is allowed only for a local development server.'
        : 'Use an HTTPS API origin without a path.');
    }

    setApiStatus('checking');
    setApiMessage('Checking the shared API…');
    setSessionError('');
    const normalized = parsed.origin;
    if (user && normalized !== apiOrigin) {
      try { await invoke('desktop_logout'); } catch { /* The next API origin still needs to be usable. */ }
      setUser(null);
      resetRooms();
    }
    await invoke<{ baseUrl: string }>('desktop_set_api_url', { baseUrl: normalized });
    setApiOrigin(normalized);
    setApiOriginDraft(normalized);
    const health = await invoke<{ live: boolean; ready: boolean }>('desktop_check_api');
    if (!health.live) throw new Error('The API is not responding. Check the address and try again.');
    if (!health.ready) throw new Error('The API is running but is not ready yet. Check the database connection and try again.');
    setApiStatus('ready');
    setApiMessage('API is ready.');
    const account = await invoke<{ user: User | null }>('desktop_me');
    setUser(account.user);
    if (account.user) setAuthEmail(account.user.email);
    return account.user;
  }, [apiOrigin, resetRooms, user]);

  useEffect(() => {
    if (bootstrapStarted.current) return;
    bootstrapStarted.current = true;
    const bootstrap = async () => {
      setSessionLoading(true);
      if (!apiOrigin) {
        setApiStatus('unconfigured');
        setApiMessage('Set the API origin to continue.');
        setSessionLoading(false);
        return;
      }
      try {
        await connectToApi(apiOrigin);
      } catch (cause) {
        setUser(null);
        setApiStatus('unavailable');
        setApiMessage(readableError(cause));
        setSessionError(readableError(cause));
      } finally {
        setSessionLoading(false);
      }
    };
    void bootstrap();
    // The API is selected once when this process starts; changing it goes through the settings form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user) return;
    setProfileUsername(user.profile.username);
    setProfileDisplayName(user.profile.displayName);
    void invoke<string>('desktop_runtime_info').then(setRuntime).catch(() => setRuntime(''));
  }, [user]);

  const userId = user?.id;
  useEffect(() => {
    const generation = ++presenceSettingsGeneration.current;
    if (!userId) {
      setShowPresenceToFriends(null);
      setCustomStatus('');
      setSavedCustomStatus(null);
      setCustomStatusMessage('');
      setPresenceSettingsLoading(false);
      setPresenceSettingsSaving(false);
      setPresenceSettingsError('');
      return () => { presenceSettingsGeneration.current += 1; };
    }

    setShowPresenceToFriends(null);
    setCustomStatus('');
    setSavedCustomStatus(null);
    setCustomStatusMessage('');
    setPresenceSettingsLoading(true);
    setPresenceSettingsSaving(false);
    setPresenceSettingsError('');
    void invoke<unknown>('desktop_get_settings')
      .then((result) => {
        if (presenceSettingsGeneration.current !== generation) return;
        const setting = readPresenceSettings(result);
        if (setting === null) throw new Error('The account service returned unexpected privacy settings.');
        setShowPresenceToFriends(setting.showPresenceToFriends);
        setCustomStatus(setting.customStatus ?? '');
        setSavedCustomStatus(setting.customStatus);
      })
      .catch((cause: unknown) => {
        if (presenceSettingsGeneration.current === generation) setPresenceSettingsError(readableError(cause));
      })
      .finally(() => {
        if (presenceSettingsGeneration.current === generation) setPresenceSettingsLoading(false);
      });
    return () => { presenceSettingsGeneration.current += 1; };
  }, [userId, apiOrigin, presenceSettingsReload]);

  const applyApiOrigin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAction('configure-api');
    setError('');
    setNotice('');
    try {
      const account = await connectToApi(apiOriginDraft);
      setNotice(account ? `Connected to ${apiOriginDraft.trim().replace(/\/$/, '')}.` : 'API is ready. Sign in to continue.');
    } catch (cause) {
      setApiStatus('unavailable');
      setApiMessage(readableError(cause));
      setSessionError(readableError(cause));
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  };

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setAuthMessage('');
    setVerificationUrl('');
    if (authMode === 'register') {
      setAction('register');
      try {
        const result = await invoke<RegistrationResult>('desktop_register', {
          email: authEmail.trim(),
          password: authPassword,
          username: authUsername.trim(),
          displayName: authDisplayName.trim(),
        });
        setAuthMessage(result.message);
        setVerificationUrl(result.verificationUrl ?? '');
        setAuthPassword('');
      } catch (cause) {
        setError(readableError(cause));
      } finally {
        setAction(null);
      }
      return;
    }

    setAction('login');
    try {
      const result = await invoke<{ user: User }>('desktop_login', {
        email: authEmail.trim(),
        password: authPassword,
      });
      setUser(result.user);
      setAuthPassword('');
      setSessionError('');
      setAuthMessage('');
      setView('rooms');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  };

  const signOut = async () => {
    setAction('logout');
    setError('');
    setNotice('');
    try {
      await invoke('desktop_logout');
      setUser(null);
      resetRooms();
      setNotice('You have signed out.');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  };

  const updatePresenceVisibility = async (showPresence: boolean) => {
    if (presenceSettingsSaving || showPresenceToFriends === null || !userId) return;
    const generation = presenceSettingsGeneration.current;
    setPresenceSettingsSaving(true);
    setPresenceSettingsError('');
    try {
      const result = await invoke<unknown>('desktop_update_settings', {
        showPresenceToFriends: showPresence,
      });
      if (presenceSettingsGeneration.current !== generation) return;
      const setting = readPresenceSettings(result);
      if (setting === null) throw new Error('The account service returned unexpected privacy settings.');
      setShowPresenceToFriends(setting.showPresenceToFriends);
      setCustomStatus(setting.customStatus ?? '');
      setSavedCustomStatus(setting.customStatus);
    } catch (cause) {
      if (presenceSettingsGeneration.current === generation) {
        setPresenceSettingsError(readableError(cause));
      }
    } finally {
      if (presenceSettingsGeneration.current === generation) setPresenceSettingsSaving(false);
    }
  };

  const updateCustomStatus = async (value: string | null) => {
    const normalized = value?.trim() || null;
    if (
      presenceSettingsSaving ||
      presenceSettingsLoading ||
      showPresenceToFriends === null ||
      !userId ||
      normalized === savedCustomStatus
    ) return;
    const generation = presenceSettingsGeneration.current;
    setPresenceSettingsSaving(true);
    setPresenceSettingsError('');
    setCustomStatusMessage('');
    try {
      const result = await invoke<unknown>('desktop_update_custom_status', { customStatus: normalized });
      if (presenceSettingsGeneration.current !== generation) return;
      const setting = readPresenceSettings(result);
      if (setting === null) throw new Error('The account service returned unexpected privacy settings.');
      setShowPresenceToFriends(setting.showPresenceToFriends);
      setCustomStatus(setting.customStatus ?? '');
      setSavedCustomStatus(setting.customStatus);
      setCustomStatusMessage(normalized === null ? 'Custom status cleared.' : 'Custom status updated.');
    } catch (cause) {
      if (presenceSettingsGeneration.current === generation) setPresenceSettingsError(readableError(cause));
    } finally {
      if (presenceSettingsGeneration.current === generation) setPresenceSettingsSaving(false);
    }
  };

  const saveCustomStatus = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void updateCustomStatus(customStatus.trim() || null);
  };

  const editCustomStatus = (value: string) => {
    const cleaned = value.replace(/[\u0000-\u001f\u007f-\u009f]/gu, '');
    setCustomStatus(Array.from(cleaned).slice(0, 80).join(''));
    setCustomStatusMessage('');
  };

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAction('save-profile');
    setError('');
    setNotice('');
    try {
      const result = await invoke<{ user: User }>('desktop_update_profile', {
        username: profileUsername.trim(),
        displayName: profileDisplayName.trim(),
      });
      setUser(result.user);
      setNotice('Profile updated.');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  };

  if (sessionLoading) {
    return (
      <main className="session-screen" aria-busy="true">
        <div className="session-loading" role="status">
          <span className="brand-mark" aria-hidden="true">W</span>
          <span>Checking your account…</span>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <DesktopAuthScreen
        apiOriginDraft={apiOriginDraft}
        apiStatus={apiStatus}
        apiMessage={apiMessage}
        onApiOriginDraftChange={setApiOriginDraft}
        onApplyApiOrigin={(event) => void applyApiOrigin(event)}
        onBrandClick={() => setAuthMode('login')}
        onRetryApi={() => void connectToApi(apiOriginDraft).catch((cause: unknown) => setSessionError(readableError(cause)))}
        sessionError={sessionError}
        error={error}
        notice={notice}
        authMode={authMode}
        onToggleAuthMode={() => {
          setAuthMode(authMode === 'login' ? 'register' : 'login');
          setError('');
          setAuthMessage('');
          setVerificationUrl('');
        }}
        authEmail={authEmail}
        onAuthEmailChange={setAuthEmail}
        authPassword={authPassword}
        onAuthPasswordChange={setAuthPassword}
        authUsername={authUsername}
        onAuthUsernameChange={setAuthUsername}
        authDisplayName={authDisplayName}
        onAuthDisplayNameChange={setAuthDisplayName}
        action={action}
        onSubmitAuth={(event) => void submitAuth(event)}
        authMessage={authMessage}
        verificationUrl={verificationUrl}
        onCopyVerification={() => {
          void navigator.clipboard.writeText(verificationUrl).then(
            () => setNotice('Verification link copied.'),
            () => setNotice('Copy failed. Select and copy the link above.'),
          );
        }}
      />
    );
  }

  return (
    <div className="desktop-shell">
      <aside className="sidebar" aria-label="Main navigation">
        <button className="brand" onClick={() => { setView('rooms'); clearSelectedRoom(); }} type="button" aria-label="Watch home">
          <span className="brand-mark" aria-hidden="true">W</span>
          <span>Watch</span>
        </button>

        <p className="nav-label">Workspace</p>
        <nav className="navigation" aria-label="Workspace">
          <button aria-current={view === 'rooms' ? 'page' : undefined} className={`nav-item${view === 'rooms' ? ' nav-item-active' : ''}`} onClick={() => { setView('rooms'); clearSelectedRoom(); setError(''); }} type="button">
            <span className="nav-indicator" aria-hidden="true" />Rooms
          </button>
          <button aria-current={view === 'messages' ? 'page' : undefined} className={`nav-item${view === 'messages' ? ' nav-item-active' : ''}`} onClick={() => { setView('messages'); clearSelectedRoom(); setError(''); }} type="button">
            <span className="nav-indicator" aria-hidden="true" />Messages
          </button>
          <button aria-current={view === 'account' ? 'page' : undefined} className={`nav-item${view === 'account' ? ' nav-item-active' : ''}`} onClick={() => { setView('account'); setError(''); }} type="button">
            <span className="nav-indicator" aria-hidden="true" />Account
          </button>
        </nav>

        {view === 'rooms' && (
          <section className="room-nav-section" aria-labelledby="room-nav-title">
            <div className="room-nav-heading">
              <p id="room-nav-title" className="nav-label">Your rooms</p>
              <button className="icon-button" aria-label="Refresh room list" title="Refresh room list" type="button" onClick={() => void loadRooms()} disabled={roomsLoading}>
                <span aria-hidden="true">↻</span>
              </button>
            </div>
            {roomsLoading ? <p className="sidebar-muted" role="status">Loading rooms…</p> : roomList.length > 0 ? (
              <div className="room-nav-list">
                {roomList.map((room) => (
                  <button className={`room-nav-item${selectedRoom?.id === room.id ? ' room-nav-item-active' : ''}`} type="button" key={room.id} onClick={() => void openRoom(room.id)} aria-current={selectedRoom?.id === room.id ? 'page' : undefined}>
                    <span className="room-nav-symbol" aria-hidden="true">{getInitials(room.name)}</span>
                    <span className="room-nav-name">{room.name}</span>
                    <span className="room-nav-count" aria-label={`${room.memberCount} members`}>{room.memberCount}</span>
                  </button>
                ))}
              </div>
            ) : <p className="sidebar-muted">No rooms yet</p>}
          </section>
        )}

        <div className="sidebar-account">
          <span className="avatar" aria-hidden="true">{getInitials(user.profile.displayName)}</span>
          <span className="sidebar-account-copy"><strong>{user.profile.displayName}</strong><small>@{user.profile.username}</small></span>
          <button className="icon-button signout-button" type="button" onClick={() => void signOut()} disabled={action === 'logout'} aria-label="Sign out" title="Sign out">↗</button>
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

          {view === 'messages' ? (
            <section aria-labelledby="messages-title">
              <div className="section-heading">
                <div><p className="eyebrow">Stay in touch</p><h1 id="messages-title" className="section-title">Messages</h1></div>
              </div>
              <DesktopMessages />
            </section>
          ) : view === 'account' ? (
            <section aria-labelledby="account-title">
              <div className="section-heading">
                <div><p className="eyebrow">Your Watch profile</p><h1 id="account-title" className="section-title">Account</h1></div>
              </div>
              <article className="profile-card">
                <DesktopAccountSettings
                  user={user}
                  initials={getInitials(user.profile.displayName)}
                  runtime={runtime}
                  profileUsername={profileUsername}
                  profileDisplayName={profileDisplayName}
                  profileDisabled={action !== null}
                  profileSaving={action === 'save-profile'}
                  onProfileUsernameChange={setProfileUsername}
                  onProfileDisplayNameChange={setProfileDisplayName}
                  onSaveProfile={(event) => void saveProfile(event)}
                  customStatus={customStatus}
                  savedCustomStatus={savedCustomStatus}
                  customStatusMessage={customStatusMessage}
                  onCustomStatusChange={editCustomStatus}
                  onSaveCustomStatus={saveCustomStatus}
                  onClearCustomStatus={() => void updateCustomStatus(null)}
                  showPresenceToFriends={showPresenceToFriends}
                  presenceSettingsLoading={presenceSettingsLoading}
                  presenceSettingsSaving={presenceSettingsSaving}
                  presenceSettingsError={presenceSettingsError}
                  onPresenceVisibilityChange={(value) => void updatePresenceVisibility(value)}
                  onReloadPresenceSettings={() => setPresenceSettingsReload((value) => value + 1)}
                />
                <section className="account-api-settings" aria-labelledby="account-api-title">
                  <div className="api-setup-heading">
                    <div><p className="eyebrow">Service address</p><h3 id="account-api-title">Shared API</h3></div>
                    <span className={`api-status api-status-${apiStatus}`}><span aria-hidden="true" />{apiStatus === 'ready' ? 'Ready' : apiStatus === 'checking' ? 'Checking' : apiStatus === 'unavailable' ? 'Unavailable' : 'Set up'}</span>
                  </div>
                  <form className="api-form" onSubmit={(event) => void applyApiOrigin(event)}>
                    <label className="field-label" htmlFor="account-api-origin">API origin</label>
                    <div className="api-input-row">
                      <input id="account-api-origin" type="url" inputMode="url" placeholder={import.meta.env.DEV ? 'http://127.0.0.1:3001' : 'https://api.example.com'} required value={apiOriginDraft} onChange={(event) => setApiOriginDraft(event.target.value)} />
                      <button className="secondary-button" type="submit" disabled={action === 'configure-api'}>{action === 'configure-api' ? 'Checking…' : 'Apply and check'}</button>
                    </div>
                    <p className="api-hint">{import.meta.env.DEV ? 'Local HTTP is allowed for development. Use HTTPS for deployed APIs.' : 'The desktop client requires an HTTPS API origin.'}</p>
                  </form>
                  {apiMessage && <p className={`api-message${apiStatus === 'unavailable' ? ' api-message-error' : ''}`} role="status">{apiMessage}</p>}
                </section>
                <button className="secondary-button account-signout" type="button" onClick={() => void signOut()} disabled={action === 'logout'}>
                  {action === 'logout' ? 'Signing out…' : 'Sign out'}
                </button>
              </article>
            </section>
          ) : (
            <DesktopRooms
              rooms={roomList}
              roomsLoading={roomsLoading}
              roomsError={roomsError}
              selectedRoom={selectedRoom}
              roomLoading={roomLoading}
              roomName={roomName}
              inviteInput={inviteInput}
              createdInvite={createdInvite}
              copyState={copyState}
              action={action}
              userId={user.id}
              getInitials={getInitials}
              onRoomNameChange={setRoomName}
              onInviteInputChange={setInviteInput}
              onLoadRooms={() => void loadRooms()}
              onOpenRoom={(roomId) => void openRoom(roomId)}
              onCreateRoom={(event) => void createRoom(event)}
              onJoinRoom={(event) => void joinRoom(event)}
              onLeaveRoom={() => void leaveRoom()}
              onCreateInvite={() => void createInvite()}
              onCopyInvite={() => void copyInvite()}
              onBackToRooms={backToRooms}
            />
          )}
        </section>
      </main>
    </div>
  );
}

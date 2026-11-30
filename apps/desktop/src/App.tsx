import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { DesktopMessages } from './DesktopMessages';
import { DesktopPlayback } from './DesktopPlayback';
import { RoomChat } from './RoomChat';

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

type RoomSummary = {
  id: string;
  name: string;
  ownerId: string;
  createdAt: string;
  memberCount: number;
  role: 'owner' | 'member';
};

type RoomMember = {
  userId: string;
  username: string;
  displayName: string;
  role: 'owner' | 'member';
  joinedAt: string;
};

type RoomDetail = RoomSummary & { members: RoomMember[] };
type Invite = { id: string; expiresAt: string; maxUses: number; uses: number; inviteUrl: string };
type RegistrationResult = { message: string; verificationUrl?: string };
type Action = 'login' | 'register' | 'logout' | 'configure-api' | 'save-profile' | 'create-room' | 'join-room' | 'invite' | 'leave-room' | null;
type AuthMode = 'login' | 'register';
type MainView = 'rooms' | 'messages' | 'account';
type ApiStatus = 'unconfigured' | 'checking' | 'ready' | 'unavailable';

const DEVELOPMENT_API_ORIGIN = import.meta.env.DEV ? 'http://127.0.0.1:3001' : '';

function readableError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Please try again.';
}

function inviteTokenFrom(value: string): string | null {
  const trimmed = value.trim();
  if (/^[A-Za-z0-9_-]{43}$/.test(trimmed)) return trimmed;

  try {
    const url = new URL(trimmed);
    const fragment = new URLSearchParams(url.hash.replace(/^#/, ''));
    const query = new URLSearchParams(url.search);
    const token = fragment.get('invite') ?? fragment.get('token') ?? query.get('invite') ?? query.get('token');
    if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) return token;
    const pathToken = url.pathname.match(/\/(?:join\/)?([A-Za-z0-9_-]{43})\/?$/)?.[1];
    return pathToken ?? null;
  } catch {
    return null;
  }
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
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
  const [action, setAction] = useState<Action>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [view, setView] = useState<MainView>('rooms');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [roomsError, setRoomsError] = useState('');
  const [selectedRoom, setSelectedRoom] = useState<RoomDetail | null>(null);
  const [roomLoading, setRoomLoading] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [createdInvite, setCreatedInvite] = useState<Invite | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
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
      setRooms([]);
      setSelectedRoom(null);
      setCreatedInvite(null);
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
  }, [apiOrigin, user]);

  const loadRooms = useCallback(async () => {
    setRoomsLoading(true);
    setRoomsError('');
    try {
      const result = await invoke<{ rooms: RoomSummary[] }>('desktop_list_rooms');
      setRooms(result.rooms);
    } catch (cause) {
      setRoomsError(readableError(cause));
    } finally {
      setRoomsLoading(false);
    }
  }, []);

  const openRoom = useCallback(async (roomId: string) => {
    setRoomLoading(true);
    setError('');
    setNotice('');
    setCreatedInvite(null);
    try {
      const result = await invoke<{ room: RoomDetail }>('desktop_room_detail', { roomId });
      setSelectedRoom(result.room);
      setView('rooms');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setRoomLoading(false);
    }
  }, []);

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
    if (!user) {
      setRooms([]);
      setSelectedRoom(null);
      return;
    }
    setProfileUsername(user.profile.username);
    setProfileDisplayName(user.profile.displayName);
    void loadRooms();
    void invoke<string>('desktop_runtime_info').then(setRuntime).catch(() => setRuntime(''));
  }, [user, loadRooms]);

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

  const memberCountLabel = useMemo(() => {
    if (!selectedRoom) return '';
    return `${selectedRoom.memberCount} ${selectedRoom.memberCount === 1 ? 'member' : 'members'}`;
  }, [selectedRoom]);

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
      setRooms([]);
      setSelectedRoom(null);
      setCreatedInvite(null);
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

  const createRoom = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAction('create-room');
    setError('');
    setNotice('');
    try {
      const result = await invoke<{ room: RoomSummary }>('desktop_create_room', { name: roomName.trim() });
      setRoomName('');
      await loadRooms();
      await openRoom(result.room.id);
      setNotice('Room created.');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  };

  const joinRoom = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const token = inviteTokenFrom(inviteInput);
    if (!token) {
      setError('Enter a valid room invitation token or link.');
      return;
    }
    setAction('join-room');
    setError('');
    setNotice('');
    try {
      const result = await invoke<{ room: RoomSummary }>('desktop_join_invite', { token });
      setInviteInput('');
      await loadRooms();
      await openRoom(result.room.id);
      setNotice(`Joined ${result.room.name}.`);
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  };

  const createInvite = async () => {
    if (!selectedRoom) return;
    setAction('invite');
    setError('');
    setNotice('');
    setCopyState('idle');
    try {
      const result = await invoke<{ invite: Invite }>('desktop_create_invite', {
        roomId: selectedRoom.id,
        expiresInMinutes: 24 * 60,
        maxUses: 5,
      });
      setCreatedInvite(result.invite);
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  };

  const copyInvite = async () => {
    if (!createdInvite) return;
    try {
      await navigator.clipboard.writeText(createdInvite.inviteUrl);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  const leaveRoom = async () => {
    if (!selectedRoom || selectedRoom.role === 'owner') return;
    setAction('leave-room');
    setError('');
    setNotice('');
    try {
      await invoke('desktop_leave_room', { roomId: selectedRoom.id });
      setSelectedRoom(null);
      setCreatedInvite(null);
      await loadRooms();
      setNotice('You left the room.');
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
      <main className="auth-screen">
        <section className="auth-aside" aria-label="About Watch">
          <button className="brand auth-brand" type="button" onClick={() => setAuthMode('login')}>
            <span className="brand-mark" aria-hidden="true">W</span>
            <span>Watch</span>
          </button>
          <div className="auth-intro">
            <p className="eyebrow">Watch for Windows</p>
            <h1>Good stories are better together.</h1>
            <p>Sign in to find your private rooms, invite your people, and make movie night feel closer.</p>
          </div>
          <p className="auth-footnote">Independent desktop app · shared Watch account</p>
        </section>

        <section className="auth-main" aria-labelledby="auth-title">
          <div className="auth-panel">
            <p className="eyebrow">Your Watch account</p>
            <h2 id="auth-title">{authMode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
            <p className="auth-subtitle">
              {authMode === 'login'
                ? 'Use the account you share with Watch on the web.'
                : 'Your account works across Watch clients.'}
            </p>
            <section className="api-setup" aria-labelledby="api-setup-title">
              <div className="api-setup-heading">
                <div><p className="eyebrow">Connection</p><h3 id="api-setup-title">Shared API</h3></div>
                <span className={`api-status api-status-${apiStatus}`}><span aria-hidden="true" />{apiStatus === 'ready' ? 'Ready' : apiStatus === 'checking' ? 'Checking' : apiStatus === 'unavailable' ? 'Unavailable' : 'Set up'}</span>
              </div>
              <form className="api-form" onSubmit={(event) => void applyApiOrigin(event)}>
                <label className="field-label" htmlFor="auth-api-origin">API origin</label>
                <div className="api-input-row">
                  <input id="auth-api-origin" type="url" inputMode="url" placeholder={import.meta.env.DEV ? 'http://127.0.0.1:3001' : 'https://api.example.com'} required value={apiOriginDraft} onChange={(event) => setApiOriginDraft(event.target.value)} />
                  <button className="secondary-button" type="submit" disabled={action === 'configure-api'}>{action === 'configure-api' ? 'Checking…' : 'Connect'}</button>
                </div>
                <p className="api-hint">{import.meta.env.DEV ? 'Local HTTP is allowed for development. Use an HTTPS origin for deployed APIs.' : 'Use your Watch API HTTPS origin.'}</p>
              </form>
              {apiMessage && <p className={`api-message${apiStatus === 'unavailable' ? ' api-message-error' : ''}`} role="status">{apiMessage}</p>}
            </section>
            {sessionError && (
              <div className="inline-alert" role="alert">
                <span>{sessionError}</span>
                <button className="text-button" type="button" onClick={() => void connectToApi(apiOriginDraft).catch((cause: unknown) => setSessionError(readableError(cause)))}>Retry</button>
              </div>
            )}
            {error && <p className="alert alert-error" role="alert">{error}</p>}
            {authMessage && (
              <div className="alert alert-success" role="status">
                <p>{authMessage}</p>
                {verificationUrl && (
                  <div className="verification-box">
                    <p>Development verification link</p>
                    <code>{verificationUrl}</code>
                    <button className="text-button" type="button" onClick={() => {
                      void navigator.clipboard.writeText(verificationUrl).then(
                        () => setNotice('Verification link copied.'),
                        () => setNotice('Copy failed. Select and copy the link above.'),
                      );
                    }}>Copy link</button>
                  </div>
                )}
                <p className="alert-hint">Verify your email from the link we sent, then sign in.</p>
              </div>
            )}
            <form className="auth-form" onSubmit={(event) => void submitAuth(event)}>
              {authMode === 'register' && (
                <>
                  <label className="field-label" htmlFor="display-name">Display name</label>
                  <input id="display-name" autoComplete="name" maxLength={50} required value={authDisplayName} onChange={(event) => setAuthDisplayName(event.target.value)} />
                  <label className="field-label" htmlFor="username">Username</label>
                  <input id="username" autoComplete="username" minLength={3} maxLength={24} pattern="[A-Za-z0-9_]{3,24}" required value={authUsername} onChange={(event) => setAuthUsername(event.target.value)} />
                  <span className="field-hint">3–24 letters, numbers, or underscores.</span>
                </>
              )}
              <label className="field-label" htmlFor="email">Email</label>
              <input id="email" type="email" autoComplete="email" maxLength={320} required value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} />
              <label className="field-label" htmlFor="password">Password</label>
              <input id="password" type="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} minLength={authMode === 'register' ? 12 : undefined} required value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} />
              {authMode === 'register' && <span className="field-hint">Use at least 12 characters.</span>}
              <button className="primary-button auth-submit" type="submit" disabled={action !== null}>
                {action === 'login' ? 'Signing in…' : action === 'register' ? 'Creating account…' : authMode === 'login' ? 'Sign in' : 'Create account'}
              </button>
            </form>
            <p className="auth-switch">
              {authMode === 'login' ? 'New to Watch?' : 'Already have an account?'}{' '}
              <button className="text-button" type="button" onClick={() => {
                setAuthMode(authMode === 'login' ? 'register' : 'login');
                setError('');
                setAuthMessage('');
                setVerificationUrl('');
              }}>{authMode === 'login' ? 'Create an account' : 'Sign in instead'}</button>
            </p>
            {notice && <p className="sr-only" role="status">{notice}</p>}
          </div>
          <p className="auth-legal">By continuing, your account is protected by the shared Watch API.</p>
        </section>
      </main>
    );
  }

  return (
    <div className="desktop-shell">
      <aside className="sidebar" aria-label="Main navigation">
        <button className="brand" onClick={() => { setView('rooms'); setSelectedRoom(null); }} type="button" aria-label="Watch home">
          <span className="brand-mark" aria-hidden="true">W</span>
          <span>Watch</span>
        </button>

        <p className="nav-label">Workspace</p>
        <nav className="navigation" aria-label="Workspace">
          <button aria-current={view === 'rooms' ? 'page' : undefined} className={`nav-item${view === 'rooms' ? ' nav-item-active' : ''}`} onClick={() => { setView('rooms'); setSelectedRoom(null); setError(''); }} type="button">
            <span className="nav-indicator" aria-hidden="true" />Rooms
          </button>
          <button aria-current={view === 'messages' ? 'page' : undefined} className={`nav-item${view === 'messages' ? ' nav-item-active' : ''}`} onClick={() => { setView('messages'); setSelectedRoom(null); setError(''); }} type="button">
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
            {roomsLoading ? <p className="sidebar-muted" role="status">Loading rooms…</p> : rooms.length > 0 ? (
              <div className="room-nav-list">
                {rooms.map((room) => (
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
                <div className="profile-identity">
                  <span className="avatar avatar-large" aria-hidden="true">{getInitials(user.profile.displayName)}</span>
                  <div><h2>{user.profile.displayName}</h2><p>@{user.profile.username}</p></div>
                </div>
                <dl className="account-details">
                  <div><dt>Email</dt><dd>{user.email}</dd></div>
                  <div><dt>Email status</dt><dd>{user.emailVerifiedAt ? 'Verified' : 'Not verified'}</dd></div>
                  <div><dt>Desktop runtime</dt><dd>{runtime || 'Runtime information unavailable in browser preview'}</dd></div>
                  <div><dt>Session</dt><dd>Held in the app process memory; sign in again after restarting the app.</dd></div>
                </dl>
                <form className="profile-edit-form" onSubmit={(event) => void saveProfile(event)}>
                  <h3>Edit profile</h3>
                  <label className="field-label" htmlFor="desktop-profile-name">Display name</label>
                  <input id="desktop-profile-name" autoComplete="name" maxLength={50} required value={profileDisplayName} onChange={(event) => setProfileDisplayName(event.target.value)} />
                  <label className="field-label" htmlFor="desktop-profile-username">Username</label>
                  <input id="desktop-profile-username" autoComplete="username" minLength={3} maxLength={24} pattern="[A-Za-z0-9_]{3,24}" required value={profileUsername} onChange={(event) => setProfileUsername(event.target.value)} />
                  <p className="field-hint">3–24 letters, numbers, or underscores. Usernames are case-insensitive.</p>
                  <button className="secondary-button" type="submit" disabled={action !== null || (profileUsername.trim() === user.profile.username && profileDisplayName.trim() === user.profile.displayName)}>
                    {action === 'save-profile' ? 'Saving…' : 'Save profile'}
                  </button>
                </form>
                <section className="account-privacy-settings" aria-labelledby="custom-status-title">
                  <div>
                    <p className="eyebrow">Social</p>
                    <h3 id="custom-status-title">Custom status</h3>
                  </div>
                  <form className="desktop-custom-status-form" onSubmit={saveCustomStatus}>
                    <label className="field-label" htmlFor="desktop-custom-status">Status message</label>
                    <input
                      id="desktop-custom-status"
                      autoComplete="off"
                      maxLength={160}
                      aria-describedby="desktop-custom-status-hint desktop-custom-status-count"
                      value={customStatus}
                      disabled={presenceSettingsLoading || presenceSettingsSaving || showPresenceToFriends === null}
                      onChange={(event) => editCustomStatus(event.currentTarget.value)}
                    />
                    <p className="field-hint" id="desktop-custom-status-hint">Up to 80 characters. Friends and people in your current rooms can see it when presence visibility is on.</p>
                    <p className="field-hint" id="desktop-custom-status-count" aria-live="polite">{Array.from(customStatus).length} / 80</p>
                    {customStatusMessage ? <p className="presence-setting-status" role="status" aria-live="polite">{customStatusMessage}</p> : null}
                    <div className="desktop-custom-status-actions">
                      <button className="secondary-button" type="submit" disabled={presenceSettingsLoading || presenceSettingsSaving || showPresenceToFriends === null || customStatus.trim() === (savedCustomStatus ?? '')}>
                        {presenceSettingsSaving ? 'Saving…' : 'Save status'}
                      </button>
                      <button className="text-button" type="button" onClick={() => void updateCustomStatus(null)} disabled={presenceSettingsLoading || presenceSettingsSaving || savedCustomStatus === null}>
                        Clear status
                      </button>
                    </div>
                  </form>
                </section>
                <section className="account-privacy-settings" aria-labelledby="presence-visibility-title">
                  <div>
                    <p className="eyebrow">Privacy</p>
                    <h3 id="presence-visibility-title">Presence visibility</h3>
                  </div>
                  <div className="presence-setting-row">
                    <input
                      className="presence-setting-checkbox"
                      id="desktop-show-presence"
                      type="checkbox"
                      checked={showPresenceToFriends ?? false}
                      disabled={presenceSettingsLoading || presenceSettingsSaving || showPresenceToFriends === null}
                      onChange={(event) => void updatePresenceVisibility(event.currentTarget.checked)}
                    />
                    <div className="presence-setting-copy">
                      <label htmlFor="desktop-show-presence">Show when I’m online</label>
                      <p>When off, friends and room members won’t see whether you’re online, when you were last seen, or your custom status. Your room access and membership stay the same.</p>
                    </div>
                  </div>
                  {presenceSettingsLoading ? <p className="presence-setting-status" role="status">Loading account settings…</p> : null}
                  {presenceSettingsSaving ? <p className="presence-setting-status" role="status">Saving account settings…</p> : null}
                  {presenceSettingsError ? (
                    <div className="presence-setting-error" role="alert">
                      <span>{presenceSettingsError}</span>
                      <button className="text-button" type="button" disabled={presenceSettingsLoading || presenceSettingsSaving} onClick={() => setPresenceSettingsReload((value) => value + 1)}>Try again</button>
                    </div>
                  ) : null}
                </section>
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
          ) : selectedRoom ? (
            <section aria-labelledby="room-title">
              <div className="section-heading room-detail-heading">
                <div>
                  <button className="back-link" type="button" onClick={() => { setSelectedRoom(null); setCreatedInvite(null); setError(''); }}>← All rooms</button>
                  <p className="eyebrow room-eyebrow">Private room · {selectedRoom.role === 'owner' ? 'Owner' : 'Member'}</p>
                  <h1 id="room-title" className="section-title">{selectedRoom.name}</h1>
                  <p className="section-description">{memberCountLabel} · Created {formatDate(selectedRoom.createdAt)}</p>
                </div>
                <div className="room-heading-actions">
                  <button className="secondary-button" type="button" onClick={() => void openRoom(selectedRoom.id)} disabled={roomLoading}>{roomLoading ? 'Refreshing…' : 'Refresh'}</button>
                  {selectedRoom.role === 'member' && <button className="quiet-danger-button" type="button" onClick={() => void leaveRoom()} disabled={action === 'leave-room'}>{action === 'leave-room' ? 'Leaving…' : 'Leave room'}</button>}
                </div>
              </div>

              <div className="room-grid">
                <div className="room-main-column">
                  <DesktopPlayback key={selectedRoom.id} roomId={selectedRoom.id} role={selectedRoom.role} />

                  <RoomChat key={selectedRoom.id} roomId={selectedRoom.id} />

                  <article className="members-card">
                    <div className="card-heading"><div><p className="eyebrow">Room access</p><h2>Members <span>{selectedRoom.members.length}</span></h2></div></div>
                    {selectedRoom.members.length ? (
                      <ul className="member-list">
                        {selectedRoom.members.map((member) => (
                          <li key={member.userId} className="member-row">
                            <span className="avatar" aria-hidden="true">{getInitials(member.displayName)}</span>
                            <span className="member-copy"><strong>{member.displayName}</strong><small>@{member.username}</small></span>
                            <span className={`role-badge${member.role === 'owner' ? ' role-owner' : ''}`}>{member.role === 'owner' ? 'Owner' : 'Member'}</span>
                          </li>
                        ))}
                      </ul>
                    ) : <p className="empty-inline">No member details are available.</p>}
                  </article>
                </div>

                <aside className="room-side-column" aria-label="Room options">
                  {selectedRoom.role === 'owner' && (
                    <article className="invite-card">
                      <div className="card-heading"><div><p className="eyebrow">Bring your people</p><h2>Invite to room</h2></div><span className="invite-mark" aria-hidden="true">↗</span></div>
                      <p className="card-description">Create a private link that can be used up to 5 times and expires in 24 hours.</p>
                      <button className="primary-button full-width" type="button" onClick={() => void createInvite()} disabled={action === 'invite'}>{action === 'invite' ? 'Creating invite…' : createdInvite ? 'Create another link' : 'Create invite link'}</button>
                      {createdInvite && (
                        <div className="created-invite" aria-live="polite">
                          <p className="invite-expiry">Expires {formatDate(createdInvite.expiresAt)} · {createdInvite.maxUses} uses</p>
                          <label className="field-label" htmlFor="created-invite-url">Invite link</label>
                          <input id="created-invite-url" className="invite-url" readOnly value={createdInvite.inviteUrl} onFocus={(event) => event.currentTarget.select()} />
                          <button className="secondary-button full-width" type="button" onClick={() => void copyInvite()}>{copyState === 'copied' ? 'Copied' : 'Copy link'}</button>
                          {copyState === 'failed' && <p className="field-hint" role="status">Copy was unavailable. Select the link above and copy it.</p>}
                        </div>
                      )}
                    </article>
                  )}
                  <article className="room-info-card">
                    <p className="eyebrow">Room details</p>
                    <dl className="compact-details">
                      <div><dt>Created</dt><dd>{formatDate(selectedRoom.createdAt)}</dd></div>
                      <div><dt>Your role</dt><dd>{selectedRoom.role === 'owner' ? 'Owner' : 'Member'}</dd></div>
                      <div><dt>Access</dt><dd>Private to room members</dd></div>
                    </dl>
                  </article>
                </aside>
              </div>
            </section>
          ) : (
            <section aria-labelledby="rooms-title">
              <div className="section-heading rooms-heading">
                <div><p className="eyebrow">Your watch spaces</p><h1 id="rooms-title" className="section-title">Rooms</h1><p className="section-description">Private spaces to plan a night in and invite your friends.</p></div>
                <button className="secondary-button" type="button" onClick={() => void loadRooms()} disabled={roomsLoading}>{roomsLoading ? 'Refreshing…' : 'Refresh rooms'}</button>
              </div>

              {roomsError && <div className="inline-alert room-load-alert" role="alert"><span>{roomsError}</span><button className="text-button" type="button" onClick={() => void loadRooms()}>Retry</button></div>}

              <div className="room-actions-grid">
                <article className="action-card create-room-card">
                  <div className="action-card-symbol" aria-hidden="true">+</div>
                  <p className="eyebrow">Start together</p>
                  <h2>Create a room</h2>
                  <p>Make a private space and invite people with a link.</p>
                  <form className="room-form" onSubmit={(event) => void createRoom(event)}>
                    <label className="field-label" htmlFor="new-room-name">Room name</label>
                    <input id="new-room-name" maxLength={80} required placeholder="Friday film night" value={roomName} onChange={(event) => setRoomName(event.target.value)} />
                    <button className="primary-button full-width" type="submit" disabled={action === 'create-room'}>{action === 'create-room' ? 'Creating room…' : 'Create room'}</button>
                  </form>
                </article>
                <article className="action-card join-room-card">
                  <div className="action-card-symbol join-symbol" aria-hidden="true">↗</div>
                  <p className="eyebrow">Got an invite?</p>
                  <h2>Join a room</h2>
                  <p>Paste a room invite link or its 43 character token.</p>
                  <form className="room-form" onSubmit={(event) => void joinRoom(event)}>
                    <label className="field-label" htmlFor="invite-input">Invite link or token</label>
                    <input id="invite-input" autoComplete="off" required placeholder="https://…/join#invite=…" value={inviteInput} onChange={(event) => setInviteInput(event.target.value)} />
                    <button className="secondary-button full-width" type="submit" disabled={action === 'join-room'}>{action === 'join-room' ? 'Joining room…' : 'Join room'}</button>
                  </form>
                </article>
              </div>

              <div className="rooms-list-header"><div><p className="eyebrow">Private to you</p><h2>Your rooms <span>{rooms.length}</span></h2></div></div>
              {roomsLoading && rooms.length === 0 ? <p className="loading-inline" role="status">Loading your rooms…</p> : rooms.length ? (
                <div className="room-card-list">
                  {rooms.map((room) => (
                    <button className="room-card" key={room.id} type="button" onClick={() => void openRoom(room.id)}>
                      <span className="room-card-art" aria-hidden="true">{getInitials(room.name)}</span>
                      <span className="room-card-copy"><span className="room-card-name">{room.name}</span><span className="room-card-meta">{room.role === 'owner' ? 'Owner' : 'Member'} · {room.memberCount} {room.memberCount === 1 ? 'member' : 'members'}</span></span>
                      <span className="room-card-arrow" aria-hidden="true">→</span>
                    </button>
                  ))}
                </div>
              ) : <div className="empty-rooms"><span className="empty-orbit" aria-hidden="true">✦</span><h3>Your next movie night starts here.</h3><p>Create a room or join one with an invite link.</p></div>}
            </section>
          )}
        </section>
      </main>
    </div>
  );
}

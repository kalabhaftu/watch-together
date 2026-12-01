import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { DesktopAuthenticatedWorkspace, type DesktopMainView } from './DesktopAuthenticatedWorkspace';
import { DesktopAuthScreen } from './DesktopAuthScreen';
import type { ApiStatus, AuthMode, DesktopAction, DesktopUser } from './desktop-contracts';
import { useDesktopRooms } from './useDesktopRooms';
import { useDesktopAccountSettings } from './useDesktopAccountSettings';

type RegistrationResult = { message: string; verificationUrl?: string };
type MainView = DesktopMainView;

const DEVELOPMENT_API_ORIGIN = import.meta.env.DEV ? 'http://127.0.0.1:3001' : '';

function readableError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Please try again.';
}

function getInitials(value: string): string {
  const words = value.trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => Array.from(word)[0]?.toUpperCase() ?? '').join('') || 'W';
}

export default function App() {
  const [user, setUser] = useState<DesktopUser | null>(null);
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
  const bootstrapStarted = useRef(false);

  const showRoomsView = useCallback(() => setView('rooms'), []);
  const {
    rooms: roomList,
    roomsLoading,
    roomsError,
    selectedRoom,
    roomLoading,
    roomName,
    createdInvite,
    copyState,
    setRoomName,
    loadRooms,
    openRoom,
    createRoom,
    createInvite,
    copyInvite,
    leaveRoom,
    resetRooms,
    clearSelectedRoom,
    backToRooms,
    onRoomMetadataSaved,
    removeRoomMember,
    setRoomLocked,
    setRoomCapacity,
    setRoomPassword,
    transferRoomOwnership,
    onRoomInviteRevoked,
  } = useDesktopRooms({
    userId: user?.id ?? null,
    setAction,
    setError,
    setNotice,
    showRoomsView,
    readableError,
  });

  const {
    runtime,
    profileUsername,
    profileDisplayName,
    setProfileUsername,
    setProfileDisplayName,
    saveProfile,
    customStatus,
    savedCustomStatus,
    customStatusMessage,
    editCustomStatus,
    saveCustomStatus,
    updateCustomStatus,
    showPresenceToFriends,
    presenceSettingsLoading,
    presenceSettingsSaving,
    presenceSettingsError,
    updatePresenceVisibility,
    reloadPresenceSettings,
  } = useDesktopAccountSettings({
    user,
    apiOrigin,
    setUser,
    setAction,
    setError,
    setNotice,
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
    const account = await invoke<{ user: DesktopUser | null }>('desktop_me');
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
      const result = await invoke<{ user: DesktopUser }>('desktop_login', {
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
    <DesktopAuthenticatedWorkspace
      user={user}
      view={view}
      action={action}
      error={error}
      notice={notice}
      rooms={{
        rooms: roomList,
        roomsLoading,
        roomsError,
        selectedRoom,
        roomLoading,
        roomName,
        createdInvite,
        copyState,
        action,
        userId: user.id,
        getInitials,
        onRoomNameChange: setRoomName,
        onLoadRooms: () => void loadRooms(),
        onOpenRoom: (roomId) => void openRoom(roomId),
        onCreateRoom: (event) => void createRoom(event),
        onInviteJoined: async (room) => {
          await loadRooms();
          await openRoom(room.id);
          setNotice(`Joined ${room.name}.`);
        },
        onLeaveRoom: () => void leaveRoom(),
        onCreateInvite: () => void createInvite(),
        onCopyInvite: () => void copyInvite(),
        onRoomMetadataSaved,
        onRemoveRoomMember: removeRoomMember,
        onSetRoomLocked: setRoomLocked,
        onSetRoomCapacity: setRoomCapacity,
        onSetRoomPassword: setRoomPassword,
        onTransferRoomOwnership: transferRoomOwnership,
        onInviteRevoked: onRoomInviteRevoked,
        onBackToRooms: backToRooms,
      }}
      accountSettings={{
        user,
        initials: getInitials(user.profile.displayName),
        runtime,
        profileUsername,
        profileDisplayName,
        profileDisabled: action !== null,
        profileSaving: action === 'save-profile',
        onProfileUsernameChange: setProfileUsername,
        onProfileDisplayNameChange: setProfileDisplayName,
        onSaveProfile: (event) => void saveProfile(event),
        customStatus,
        savedCustomStatus,
        customStatusMessage,
        onCustomStatusChange: editCustomStatus,
        onSaveCustomStatus: (event) => void saveCustomStatus(event),
        onClearCustomStatus: () => void updateCustomStatus(null),
        showPresenceToFriends,
        presenceSettingsLoading,
        presenceSettingsSaving,
        presenceSettingsError,
        onPresenceVisibilityChange: (value) => void updatePresenceVisibility(value),
        onReloadPresenceSettings: reloadPresenceSettings,
      }}
      apiConnection={{
        status: apiStatus,
        origin: apiOrigin,
        originDraft: apiOriginDraft,
        message: apiMessage,
        onOriginDraftChange: setApiOriginDraft,
        onApply: (event) => void applyApiOrigin(event),
      }}
      getInitials={getInitials}
      onHome={() => { setView('rooms'); clearSelectedRoom(); }}
      onNavigate={(nextView) => {
        setView(nextView);
        if (nextView === 'rooms' || nextView === 'messages') clearSelectedRoom();
        setError('');
      }}
      onSignOut={() => void signOut()}
    />
  );
}

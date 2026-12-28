import { useCallback, useState } from 'react';
import { DesktopAuthenticatedWorkspace, type DesktopMainView } from './DesktopAuthenticatedWorkspace';
import { DesktopAuthScreen } from './DesktopAuthScreen';
import type { DesktopAction, DesktopUser, RoomSummary } from './desktop-contracts';
import { useDesktopRooms } from './useDesktopRooms';
import { useDesktopAccountSettings } from './useDesktopAccountSettings';
import { useDesktopSession } from './useDesktopSession';
import { readableDesktopError } from './desktop-error-message';
import { DesktopDirectCallsProvider } from './DesktopDirectCallsProvider';
import { DesktopToastProvider } from './DesktopToastProvider';

type MainView = DesktopMainView;

function getInitials(value: string): string {
  const words = value.trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => Array.from(word)[0]?.toUpperCase() ?? '').join('') || 'W';
}

export default function App() {
  const [action, setAction] = useState<DesktopAction>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [view, setView] = useState<MainView>('home');

  const showRoomsView = useCallback(() => setView('rooms'), []);
  const session = useDesktopSession({
    setAction,
    setError,
    setNotice,
    setMainView: setView,
    readableError: readableDesktopError,
  });
  const {
    user,
    setUser,
    sessionLoading,
    sessionError,
    apiOrigin,
    apiOriginDraft,
    setApiOriginDraft,
    apiStatus,
    apiMessage,
    authMode,
    authEmail,
    setAuthEmail,
    authPassword,
    setAuthPassword,
    authUsername,
    setAuthUsername,
    authDisplayName,
    setAuthDisplayName,
    authMessage,
    verificationUrl,
    applyApiOrigin,
    submitAuth,
    signOut,
    retryApiConnection,
    showLoginMode,
    toggleAuthMode,
  } = session;
  const {
    rooms: roomList,
    roomsLoading,
    roomsError,
    selectedRoom,
    roomLoading,
    createdInvite,
    copyState,
    pendingFavoriteRoomIds,
    loadRooms,
    openRoom,
    createInvite,
    copyInvite,
    leaveRoom,
    clearSelectedRoom,
    backToRooms,
    onRoomMetadataSaved,
    setRoomFavorite,
    removeRoomMember,
    banRoomMember,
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
    readableError: readableDesktopError,
  });

  function acceptGuestAccount(account: DesktopUser, room?: RoomSummary) {
    setUser(account);
    setError('');
    setNotice('');
    setView(room ? 'rooms' : 'home');
    if (room) void openRoom(room.id);
  }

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
    clearCustomStatus,
    showPresenceToFriends,
    presenceSettingsLoading,
    presenceSettingsSaving,
    presenceSettingsError,
    updatePresenceVisibility,
    reloadPresenceSettings,
    discoveryPrivacy,
  } = useDesktopAccountSettings({
    user,
    apiOrigin,
    setUser,
    setAction,
    setError,
    setNotice,
    readableError: readableDesktopError,
  });

  if (sessionLoading) {
    return (
      <main className="session-screen" aria-busy="true">
        <div className="session-loading" role="status">
          <img className="brand-mark" src="/mark.svg" alt="" width="30" height="30" />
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
        onBrandClick={showLoginMode}
        onRetryApi={retryApiConnection}
        sessionError={sessionError}
        error={error}
        notice={notice}
        authMode={authMode}
        onToggleAuthMode={toggleAuthMode}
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
        onGuestAccountReady={acceptGuestAccount}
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
    <DesktopToastProvider key={user.id}>
    <DesktopDirectCallsProvider accountId={user.isGuest ? null : user.id}>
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
        createdInvite,
        copyState,
        action,
        pendingFavoriteRoomIds,
        userId: user.id,
        getInitials,
        onLoadRooms: () => void loadRooms(),
        onCreationBusyChange: (busy) => setAction((current) => busy ? 'create-room' : current === 'create-room' ? null : current),
        onOpenRoom: (roomId) => void openRoom(roomId),
        onInviteJoined: async (room) => {
          await loadRooms();
          await openRoom(room.id);
          setNotice(`Joined ${room.name}.`);
        },
        onLeaveRoom: () => void leaveRoom(),
        onCreateInvite: (options) => void createInvite(options),
        onCopyInvite: (format) => void copyInvite(format),
        onRoomMetadataSaved,
        setRoomFavorite,
        onRemoveRoomMember: removeRoomMember,
        onBanRoomMember: banRoomMember,
        onSetRoomLocked: setRoomLocked,
        onSetRoomCapacity: setRoomCapacity,
        onSetRoomPassword: setRoomPassword,
        onTransferRoomOwnership: transferRoomOwnership,
        onInviteRevoked: onRoomInviteRevoked,
        onBackToRooms: backToRooms,
      }}
      accountSettings={{
        user,
        onUserChange: setUser,
        onGuestCleared: (localDataCleared) => {
          setUser(null);
          setView('home');
          setError('');
          setNotice(localDataCleared ? 'Your guest account and this device’s pending queues were cleared.'
            : 'Your guest account was cleared. Some local pending data could not be removed.');
        },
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
        onClearCustomStatus: clearCustomStatus,
        showPresenceToFriends,
        presenceSettingsLoading,
        presenceSettingsSaving,
        presenceSettingsError,
        onPresenceVisibilityChange: (value) => void updatePresenceVisibility(value),
        onReloadPresenceSettings: reloadPresenceSettings,
        discoveryPrivacy,
        onSessionExpired: () => {
          setUser(null);
          setError('Your desktop session has expired. Sign in again to continue.');
          setNotice('');
        },
        onAccountExportStarted: () => {
          setNotice('Your account export download has started. Keep the file private.');
          setError('');
        },
        onAccountDeleted: (localDataCleared) => {
          setUser(null);
          setView('rooms');
          setError('');
          setNotice(localDataCleared
            ? 'Your account was deleted. Shared room and message history remains, and this device’s pending queues were cleared.'
            : 'Your account was deleted and shared history remains. Some pending data could not be cleared on this device; it cannot send because the account was deleted.');
        },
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
      onHome={() => { setView('home'); clearSelectedRoom(); }}
      onNavigate={(nextView) => {
        setView(nextView);
        if (nextView === 'home' || nextView === 'rooms' || nextView === 'messages') clearSelectedRoom();
        setError('');
      }}
      onSignOut={() => void signOut()}
    />
    </DesktopDirectCallsProvider>
    </DesktopToastProvider>
  );
}

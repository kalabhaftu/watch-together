import { useCallback, useState } from 'react';
import { DesktopAuthenticatedWorkspace, type DesktopMainView } from './DesktopAuthenticatedWorkspace';
import { DesktopAuthScreen } from './DesktopAuthScreen';
import type { DesktopAction } from './desktop-contracts';
import { useDesktopRooms } from './useDesktopRooms';
import { useDesktopAccountSettings } from './useDesktopAccountSettings';
import { useDesktopSession } from './useDesktopSession';

type MainView = DesktopMainView;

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
    readableError,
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
    roomName,
    createdInvite,
    copyState,
    pendingFavoriteRoomIds,
    setRoomName,
    loadRooms,
    openRoom,
    createRoom,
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
    clearCustomStatus,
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
        pendingFavoriteRoomIds,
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
  );
}

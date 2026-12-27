import { DesktopFriendSearch } from './DesktopFriendSearch';
import { DesktopFriendsDirectory } from './DesktopFriendsDirectory';
import { DesktopFriendRequests } from './DesktopFriendRequests';
import { useDesktopFriends } from './useDesktopFriends';

export function DesktopFriends({ accountId }: { accountId: string }) {
  const [view, setView] = useState<'all' | 'online' | 'requests' | 'add'>('all');
  const {
    state,
    book,
    refreshing,
    busyAction,
    error,
    errorAnnouncedByToast,
    feedback,
    loadFriends,
    sendRequest,
    acceptRequest,
    removeRequest,
    removeFriend,
    markSignedOut,
  } = useDesktopFriends();

  if (state === 'loading') {
    return <article className="desktop-friends-card" role="status" aria-live="polite"><p className="desktop-friends-state">Loading friends and requests…</p></article>;
  }
  if (state === 'signed-out') {
    return (
      <article className="desktop-friends-card" role="status">
        <h2>Sign in to see your friends</h2>
        <p className="desktop-friends-state">In Account, sign out and sign back in to view your friends and requests.</p>
      </article>
    );
  }
  if (state === 'unavailable' || !book) {
    return (
      <article className="desktop-friends-card" role="status">
        <h2>Friends are unavailable</h2>
        <p className="desktop-friends-state">{error || 'Unable to load friends and requests. Try again.'}</p>
        <button className="secondary-button" type="button" onClick={() => void loadFriends(true)} disabled={refreshing}>Try again</button>
      </article>
    );
  }

  const busy = busyAction !== null;
  const requestLimitReached = book.outgoingRequests.length >= 100;

  return (
    <div className="desktop-friends">
      <nav className="desktop-friends-tabs" aria-label="Friends views">
        {([
          ['all', 'All', UserGroupIcon],
          ['online', 'Online', UserCheck01Icon],
          ['requests', 'Requests', UserMultiple02Icon],
          ['add', 'Add friend', UserAdd01Icon],
        ] as const).map(([key, label, icon]) => (
          <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}>
            <HugeiconsIcon icon={icon} size={19} aria-hidden />{label}
            {key === 'requests' && book.incomingRequests.length > 0 ? <span>{book.incomingRequests.length}</span> : null}
          </button>
        ))}
      </nav>
      {view === 'add' ? <DesktopFriendSearch
        accountId={accountId}
        busy={busy}
        sending={busyAction === 'send'}
        requestLimitReached={requestLimitReached}
        refreshing={refreshing}
        onRefresh={() => { void loadFriends(false); }}
        onSend={sendRequest}
        onUnauthorized={markSignedOut}
      /> : null}

      {error ? <p className="desktop-friends-error" role={errorAnnouncedByToast ? undefined : 'alert'}>{error}</p> : null}
      {feedback ? <p className="desktop-friends-feedback">{feedback}</p> : null}

      {view === 'all' || view === 'online' ? <DesktopFriendsDirectory
        accountId={accountId}
        friends={book.friends}
        onlineOnly={view === 'online'}
        busy={busy}
        onRemove={(friend) => { void removeFriend(friend); }}
      /> : null}
      {view === 'requests' ? <DesktopFriendRequests
        accountId={accountId}
        incomingRequests={book.incomingRequests}
        outgoingRequests={book.outgoingRequests}
        busy={busy}
        busyAction={busyAction}
        onAccept={(request) => { void acceptRequest(request); }}
        onDecline={(request) => { void removeRequest(request, 'incoming'); }}
        onCancel={(request) => { void removeRequest(request, 'outgoing'); }}
      /> : null}
    </div>
  );
}
import { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { UserAdd01Icon, UserCheck01Icon, UserGroupIcon, UserMultiple02Icon } from '@hugeicons/core-free-icons';

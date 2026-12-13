import { DesktopFriendSearch } from './DesktopFriendSearch';
import { DesktopFriendsDirectory } from './DesktopFriendsDirectory';
import { DesktopFriendRequests } from './DesktopFriendRequests';
import { useDesktopFriends } from './useDesktopFriends';

export function DesktopFriends({ accountId }: { accountId: string }) {
  const {
    state,
    book,
    refreshing,
    busyAction,
    error,
    feedback,
    loadFriends,
    sendRequest,
    acceptRequest,
    removeRequest,
    removeFriend,
    markSignedOut,
  } = useDesktopFriends();

  if (state === 'loading') {
    return <article className="desktop-friends-card" role="status" aria-live="polite"><p className="desktop-friends-state">Loading your friends and requests…</p></article>;
  }
  if (state === 'signed-out') {
    return (
      <article className="desktop-friends-card" role="status">
        <h2>Sign in to see your friends</h2>
        <p className="desktop-friends-state">Your friends and requests are private to your account. Sign out from Account and sign back in to continue.</p>
      </article>
    );
  }
  if (state === 'unavailable' || !book) {
    return (
      <article className="desktop-friends-card" role="status">
        <h2>Friends are unavailable</h2>
        <p className="desktop-friends-state">{error || 'The friends service could not load your account data.'}</p>
        <button className="secondary-button" type="button" onClick={() => void loadFriends(true)} disabled={refreshing}>Try again</button>
      </article>
    );
  }

  const busy = busyAction !== null;
  const requestLimitReached = book.outgoingRequests.length >= 100;

  return (
    <div className="desktop-friends">
      <DesktopFriendSearch
        accountId={accountId}
        busy={busy}
        sending={busyAction === 'send'}
        requestLimitReached={requestLimitReached}
        refreshing={refreshing}
        onRefresh={() => { void loadFriends(false); }}
        onSend={sendRequest}
        onUnauthorized={markSignedOut}
      />

      {error ? <p className="desktop-friends-error" role="alert">{error}</p> : null}
      {feedback ? <p className="desktop-friends-feedback" role="status" aria-live="polite">{feedback}</p> : null}

      <DesktopFriendsDirectory
        accountId={accountId}
        friends={book.friends}
        busy={busy}
        onRemove={(friend) => { void removeFriend(friend); }}
      />
      <DesktopFriendRequests
        accountId={accountId}
        incomingRequests={book.incomingRequests}
        outgoingRequests={book.outgoingRequests}
        busy={busy}
        busyAction={busyAction}
        onAccept={(request) => { void acceptRequest(request); }}
        onDecline={(request) => { void removeRequest(request, 'incoming'); }}
        onCancel={(request) => { void removeRequest(request, 'outgoing'); }}
      />
    </div>
  );
}

import { useDesktopFriendSearch } from './useDesktopFriendSearch';
import { DesktopProfileAvatar } from './DesktopProfileAvatar';

export function DesktopFriendSearch({
  accountId,
  busy,
  sending,
  requestLimitReached,
  refreshing,
  onRefresh,
  onSend,
  onUnauthorized,
}: {
  accountId: string;
  busy: boolean;
  sending: boolean;
  requestLimitReached: boolean;
  refreshing: boolean;
  onRefresh(): void;
  onSend(username: string): Promise<boolean>;
  onUnauthorized(): void;
}) {
  const search = useDesktopFriendSearch(onUnauthorized);
  const resultUser = search.user;

  async function sendRequest(username: string) {
    if (await onSend(username)) search.clear();
  }

  return (
    <article className="desktop-friends-card desktop-friends-add-card">
      <header className="desktop-friends-heading">
        <div><p className="eyebrow">Grow your circle</p><h2>Add a friend</h2></div>
        <button className="text-button" type="button" onClick={onRefresh} disabled={refreshing || busy}>
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>
      <p className="desktop-friends-description">Look up the exact Watch username. Only eligible accounts appear.</p>
      <form className="desktop-friend-add-form" onSubmit={(event) => { event.preventDefault(); void search.search(); }}>
        <label htmlFor="desktop-friend-username">Username</label>
        <div className="desktop-friend-add-controls">
          <div className="desktop-friend-username-field">
            <span aria-hidden="true">@</span>
            <input
              id="desktop-friend-username"
              autoComplete="off"
              maxLength={25}
              value={search.username}
              onChange={(event) => search.setUsername(event.currentTarget.value)}
              placeholder="username"
              aria-describedby="desktop-friend-username-hint"
              disabled={busy || requestLimitReached || search.state === 'searching'}
            />
          </div>
          <button className="primary-button" type="submit" disabled={busy || requestLimitReached || search.state === 'searching'}>
            {search.state === 'searching' ? 'Searching…' : 'Search'}
          </button>
        </div>
        <span id="desktop-friend-username-hint" className="field-hint">Exact match · 3–24 letters, numbers, or underscores.</span>
        {requestLimitReached ? <span className="field-hint">You have reached the pending request limit.</span> : null}
      </form>
      {search.error ? <p className="desktop-friends-error" role="alert">{search.error}</p> : null}
      {search.state === 'searching' ? <p className="desktop-friends-feedback" role="status">Searching usernames…</p> : null}
      {search.state === 'not-found' ? <p className="desktop-friends-empty" role="status">No addable account matched that username.</p> : null}
      {resultUser ? (
        <ul className="desktop-friends-list" aria-label="Search result">
          <li className="desktop-friend-row">
            <DesktopProfileAvatar viewerId={accountId} targetId={resultUser.id} initials={Array.from(resultUser.displayName)[0]?.toUpperCase() ?? 'W'} />
            <span className="desktop-friend-copy"><strong>{resultUser.displayName}</strong><span>@{resultUser.username}</span></span>
            <button
              className="primary-button desktop-friend-action"
              type="button"
              disabled={busy || sending || requestLimitReached}
              aria-label={`Send a friend request to @${resultUser.username}`}
              onClick={() => void sendRequest(resultUser.username)}
            >
              {sending ? 'Sending…' : 'Send request'}
            </button>
          </li>
        </ul>
      ) : null}
    </article>
  );
}

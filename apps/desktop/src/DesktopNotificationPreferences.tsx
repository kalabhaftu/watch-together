import type { UnifiedNotificationPreferences as Preferences } from '../../../packages/contracts/notification-unified-preferences';

type LoadState = 'loading' | 'ready' | 'signed-out' | 'unavailable';
type PreferenceKey = keyof Preferences;

export function DesktopNotificationPreferences({
  state,
  preferences,
  saving,
  error,
  onChange,
  onRetry,
}: {
  state: LoadState;
  preferences: Preferences | null;
  saving: PreferenceKey | null;
  error: string;
  onChange(key: PreferenceKey, value: boolean): void;
  onRetry(): void;
}) {
  return (
    <section className="desktop-notification-card" aria-labelledby="desktop-notification-preferences-title">
      <header className="desktop-notification-heading">
        <div><h2 id="desktop-notification-preferences-title">Notification preferences</h2></div>
      </header>
      <p className="desktop-notification-description">Choose which activity appears in your notification feed.</p>
      {state === 'loading' ? <p className="desktop-notification-state" role="status">Loading preferences…</p> : null}
      {state === 'unavailable' ? (
        <div className="desktop-notification-state" role="status">
          <p>{error || 'Notification preferences are unavailable.'}</p>
          <button className="secondary-button" type="button" onClick={onRetry}>Try again</button>
        </div>
      ) : null}
      {state === 'ready' && preferences ? (
        <div className="desktop-notification-preference-list">
          <label>
            <span><strong>Friend requests</strong><small>Show alerts when someone sends you a friend request.</small></span>
            <input type="checkbox" checked={preferences.friendRequests} onChange={(event) => onChange('friendRequests', event.currentTarget.checked)} disabled={saving !== null} aria-label="Receive friend request notifications" />
          </label>
          <label>
            <span><strong>Direct messages</strong><small>Show alerts for new messages from your friends.</small></span>
            <input type="checkbox" checked={preferences.directMessages} onChange={(event) => onChange('directMessages', event.currentTarget.checked)} disabled={saving !== null} aria-label="Receive direct message notifications" />
          </label>
          <label>
            <span><strong>Room mentions</strong><small>Show alerts when someone mentions you in room chat.</small></span>
            <input type="checkbox" checked={preferences.roomMentions} onChange={(event) => onChange('roomMentions', event.currentTarget.checked)} disabled={saving !== null} aria-label="Receive room mention notifications" />
          </label>
          <label>
            <span><strong>Room invitations</strong><small>Show alerts when a friend invites you to a private room.</small></span>
            <input type="checkbox" checked={preferences.roomInvitations} onChange={(event) => onChange('roomInvitations', event.currentTarget.checked)} disabled={saving !== null} aria-label="Receive room invitation notifications" />
          </label>
          <label>
            <span><strong>Video processing</strong><small>Show alerts when a private video finishes processing.</small></span>
            <input type="checkbox" checked={preferences.mediaProcessing} onChange={(event) => onChange('mediaProcessing', event.currentTarget.checked)} disabled={saving !== null} aria-label="Receive media processing notifications" />
          </label>
          <label>
            <span><strong>Account security</strong><small>Show alerts when your password or email address changes.</small></span>
            <input type="checkbox" checked={preferences.accountSecurity} onChange={(event) => onChange('accountSecurity', event.currentTarget.checked)} disabled={saving !== null} aria-label="Receive account security notifications" />
          </label>
          {saving ? <p className="desktop-notification-state" role="status">Saving preference…</p> : null}
          {error ? <p className="desktop-notification-error" role="alert">{error}</p> : null}
        </div>
      ) : null}
    </section>
  );
}

'use client';

import type { NotificationPreferences } from './notifications-contract';

type PreferenceKey = keyof NotificationPreferences;

export function NotificationPreferencesPanel({
  preferences,
  state,
  error,
  saving,
  onChange,
  onRetry,
}: {
  preferences: NotificationPreferences | null;
  state: 'loading' | 'ready' | 'signed-out' | 'unavailable';
  error: string;
  saving: PreferenceKey | null;
  onChange: (key: PreferenceKey, value: boolean) => void;
  onRetry: () => void;
}) {
  return (
    <section className="notification-preferences" aria-labelledby="notification-preferences-title">
      <div>
        <p className="eyebrow">Your choices</p>
        <h2 id="notification-preferences-title">Notification preferences</h2>
        <p>Choose which activity appears in your notification feed.</p>
      </div>
      {state === 'loading' ? <p className="notification-state" role="status">Loading preferences…</p> : null}
      {state === 'unavailable' ? (
        <div className="notification-state" role="status">
          <p>{error || 'Notification preferences are unavailable.'}</p>
          <button className="text-action" type="button" onClick={onRetry}>Try again</button>
        </div>
      ) : null}
      {state === 'ready' && preferences ? (
        <div className="notification-preference-list">
          <label>
            <span><strong>Friend requests</strong><small>Show alerts when someone sends you a friend request.</small></span>
            <input
              type="checkbox"
              checked={preferences.friendRequests}
              onChange={(event) => onChange('friendRequests', event.currentTarget.checked)}
              disabled={saving !== null}
              aria-label="Receive friend request notifications"
            />
          </label>
          <label>
            <span><strong>Direct messages</strong><small>Show alerts for new messages from your friends.</small></span>
            <input
              type="checkbox"
              checked={preferences.directMessages}
              onChange={(event) => onChange('directMessages', event.currentTarget.checked)}
              disabled={saving !== null}
              aria-label="Receive direct message notifications"
            />
          </label>
          <label>
            <span><strong>Room mentions</strong><small>Show alerts when someone mentions you in room chat.</small></span>
            <input
              type="checkbox"
              checked={preferences.roomMentions}
              onChange={(event) => onChange('roomMentions', event.currentTarget.checked)}
              disabled={saving !== null}
              aria-label="Receive room mention notifications"
            />
          </label>
          <label>
            <span><strong>Room invitations</strong><small>Show alerts when a friend invites you to a room.</small></span>
            <input
              type="checkbox"
              checked={preferences.roomInvitations}
              onChange={(event) => onChange('roomInvitations', event.currentTarget.checked)}
              disabled={saving !== null}
              aria-label="Receive room invitation notifications"
            />
          </label>
          {saving ? <p className="notification-preference-saving" role="status">Saving preference…</p> : null}
          {error ? <p className="notification-feedback is-error" role="alert">{error}</p> : null}
        </div>
      ) : null}
    </section>
  );
}

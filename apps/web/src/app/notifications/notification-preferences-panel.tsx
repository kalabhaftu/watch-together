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
        <h2 id="notification-preferences-title">Notification preferences</h2>
        <p>Choose what appears in your feed.</p>
      </div>
      {state === 'loading' ? (
        <p className="notification-state" role="status">
          Loading preferences…
        </p>
      ) : null}
      {state === 'unavailable' ? (
        <div className="notification-state" role="status">
          <p>{error || 'Notification preferences are unavailable.'}</p>
          <button className="text-action" type="button" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : null}
      {state === 'ready' && preferences ? (
        <div className="notification-preference-list">
          <label>
            <span>
              <strong>Friend requests</strong>
              <small>When someone wants to add you</small>
            </span>
            <input
              type="checkbox"
              checked={preferences.friendRequests}
              onChange={(event) => onChange('friendRequests', event.currentTarget.checked)}
              disabled={saving !== null}
            />
          </label>
          <label>
            <span>
              <strong>Direct messages</strong>
              <small>When a friend sends a message</small>
            </span>
            <input
              type="checkbox"
              checked={preferences.directMessages}
              onChange={(event) => onChange('directMessages', event.currentTarget.checked)}
              disabled={saving !== null}
            />
          </label>
          <label>
            <span>
              <strong>Room mentions</strong>
              <small>When someone mentions you in chat</small>
            </span>
            <input
              type="checkbox"
              checked={preferences.roomMentions}
              onChange={(event) => onChange('roomMentions', event.currentTarget.checked)}
              disabled={saving !== null}
            />
          </label>
          <label>
            <span>
              <strong>Room invitations</strong>
              <small>When a friend invites you to join</small>
            </span>
            <input
              type="checkbox"
              checked={preferences.roomInvitations}
              onChange={(event) => onChange('roomInvitations', event.currentTarget.checked)}
              disabled={saving !== null}
            />
          </label>
          {saving ? (
            <p className="notification-preference-saving" role="status">
              Saving preference…
            </p>
          ) : null}
          {error ? (
            <p className="notification-feedback is-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

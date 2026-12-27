'use client';

import { Settings01Icon, Notification02Icon } from '@hugeicons/core-free-icons';
import { SectionSwitcher } from '../ui/section-switcher';

import Link from 'next/link';
import { NotificationFeed } from './notification-feed';
import { NotificationPreferencesPanel } from './notification-preferences-panel';
import { NotificationEventPreferencePanel } from './notification-event-preference-panel';
import { NotificationPushControls } from './notification-push-controls';
import { useNotificationFeed } from './use-notification-feed';
import { useNotificationPreferences } from './use-notification-preferences';

export function NotificationsDashboard() {
  const preferences = useNotificationPreferences();
  const feed = useNotificationFeed(preferences.preferencesState === 'signed-out');

  if (feed.feedState === 'signed-out' || preferences.preferencesState === 'signed-out') {
    return (
      <div className="notification-result" role="status">
        <h2>Activity and alerts</h2>
        <p>Sign in to see updates and choose your alerts.</p>
        <Link className="button-primary auth-action-link" href={`/login?next=${encodeURIComponent('/notifications')}`}>
          Sign in
        </Link>
        <Link href="/register">Create an account</Link>
      </div>
    );
  }

  if (feed.feedState === 'loading' && !feed.feed) {
    return (
      <p className="notification-state" role="status" aria-live="polite">
        Loading your notifications…
      </p>
    );
  }

  if (feed.feedState === 'unavailable' && !feed.feed) {
    return (
      <div className="notification-result" role="status">
        <h2>Notifications are unavailable</h2>
        <p>{feed.feedError || 'Could not load your notifications. Try again.'}</p>
        <button className="button-secondary" type="button" onClick={() => void feed.refresh()}>
          Try again
        </button>
      </div>
    );
  }

  if (!feed.feed) return null;

  return (
    <div className="notification-dashboard">
      <SectionSwitcher
        label="Notifications"
        sections={[
          {
            label: 'Inbox',
            icon: Notification02Icon,
            content: (
              <NotificationFeed
                feed={feed.feed}
                refreshing={feed.refreshing}
                action={feed.action}
                error={feed.feedError}
                notice={feed.notice}
                onRefresh={() => void feed.refresh()}
                onMarkRead={(item) => void feed.markOne(item)}
                onMarkAll={() => void feed.markAll()}
                onPage={feed.changePage}
              />
            ),
          },
          {
            label: 'Preferences',
            icon: Settings01Icon,
            content: (
              <>
                <NotificationPreferencesPanel
                  preferences={preferences.preferences}
                  state={preferences.preferencesState}
                  error={preferences.preferencesError}
                  saving={preferences.preferenceAction}
                  onChange={(key, value) => void preferences.updatePreference(key, value)}
                  onRetry={() => void preferences.refreshPreferences()}
                />
                <NotificationEventPreferencePanel event="mediaProcessing" />
                <NotificationEventPreferencePanel event="accountSecurity" />
                <NotificationPushControls />
              </>
            ),
          },
        ]}
      />
    </div>
  );
}

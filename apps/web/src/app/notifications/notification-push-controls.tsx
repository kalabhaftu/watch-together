'use client';

import { useNotificationPushSubscription } from './use-notification-push-subscription';

export function NotificationPushControls() {
  const push = useNotificationPushSubscription();

  return (
    <section className="notification-preferences" aria-labelledby="notification-push-title">
      <div>
        <p className="eyebrow">Device alerts</p>
        <h2 id="notification-push-title">Web push notifications</h2>
        <p>Allow this browser to show generic alerts, including when the app is closed where web push is supported. Alerts never include message text, names, or room details.</p>
      </div>

      {push.state === 'checking' ? <p className="notification-state" role="status">Checking browser notification support…</p> : null}
      {push.message ? (
        <p className={push.state === 'error' || push.state === 'denied' || push.state === 'unsupported' || push.state === 'not-configured' ? 'notification-feedback is-error' : 'notification-feedback'} role={push.state === 'error' ? 'alert' : 'status'}>
          {push.message}
        </p>
      ) : null}

      {push.hasSubscription && push.state !== 'busy' && push.state !== 'checking' ? (
        <button className="button-secondary" type="button" onClick={() => void push.disable()}>
          {push.state === 'enabled' ? 'Turn off browser notifications' : 'Remove this browser subscription'}
        </button>
      ) : null}
      {push.canEnable || push.state === 'error' ? (
        <div className="notification-feed-actions">
          {push.canEnable ? (
            <button className="button-primary" type="button" onClick={() => void push.enable()}>
              Enable browser notifications
            </button>
          ) : null}
          {push.state === 'error' ? <button className="text-action" type="button" onClick={() => void push.refresh()}>Retry</button> : null}
        </div>
      ) : null}
      {push.state === 'busy' ? <p className="notification-state" role="status">Updating browser notifications…</p> : null}
    </section>
  );
}

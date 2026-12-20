'use client';

import { useNotificationPushSubscription } from './use-notification-push-subscription';

export function NotificationPushControls() {
  const push = useNotificationPushSubscription();

  return (
    <section className="notification-preferences" aria-labelledby="notification-push-title">
      <div>
        <h2 id="notification-push-title">Web push notifications</h2>
        <p>
          This browser may show alerts even when Watch is closed. Alerts never include names, room details or message
          text.
        </p>
      </div>

      <div className="notification-live-region" role="status" aria-live="polite" aria-atomic="true">
        {push.state === 'checking'
          ? 'Checking this browser…'
          : push.state === 'busy'
            ? 'Updating browser notifications…'
            : push.state === 'error'
              ? ''
              : push.message}
      </div>
      <div className="notification-live-region" role="alert" aria-atomic="true">
        {push.state === 'error' ? push.message : ''}
      </div>
      {push.state === 'checking' ? (
        <p className="notification-state" aria-hidden="true">
          Checking this browser…
        </p>
      ) : null}
      {push.message ? (
        <p
          className={
            push.state === 'error' ||
            push.state === 'denied' ||
            push.state === 'unsupported' ||
            push.state === 'not-configured'
              ? 'notification-feedback is-error'
              : 'notification-feedback'
          }
          aria-hidden="true"
        >
          {push.message}
        </p>
      ) : null}

      {push.hasSubscription && push.state !== 'busy' && push.state !== 'checking' ? (
        <button className="button-secondary" type="button" onClick={() => void push.disable()}>
          {push.state === 'enabled' ? 'Turn off browser notifications' : 'Unsubscribe this browser'}
        </button>
      ) : null}
      {push.state === 'busy' ? (
        <p className="notification-state" aria-hidden="true">
          Updating browser notifications…
        </p>
      ) : null}
      {push.canEnable || push.state === 'error' ? (
        <div className="notification-feed-actions">
          {push.canEnable ? (
            <button className="button-primary" type="button" onClick={() => void push.enable()}>
              Enable browser notifications
            </button>
          ) : null}
          {push.state === 'error' ? (
            <button className="text-action" type="button" onClick={() => void push.refresh()}>
              Retry
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

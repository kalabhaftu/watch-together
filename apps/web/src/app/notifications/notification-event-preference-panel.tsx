'use client';

import { useEffect, useRef, useState } from 'react';
import { readNotificationEventPreference } from '../../../../../packages/contracts/notification-event-preference';

const events = {
  mediaProcessing: {
    endpoint: '/api/notifications/media-processing-preference',
    title: 'Video processing',
    label: 'Video processing complete',
    description: 'When a video in your library is ready',
  },
  accountSecurity: {
    endpoint: '/api/notifications/account-security-preference',
    title: 'Account security',
    label: 'Account security changes',
    description: 'When your password or email address changes',
  },
} as const;

async function requestPreference(endpoint: string, enabled?: boolean) {
  const response = await fetch(endpoint, {
    method: enabled === undefined ? 'GET' : 'PATCH',
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
    ...(enabled === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ enabled }) }),
  });
  const preference = response.ok ? readNotificationEventPreference(await response.json()) : null;
  if (!preference) throw new Error('Notification preference could not be saved or loaded.');
  return preference.enabled;
}

export function NotificationEventPreferencePanel({ event }: { event: keyof typeof events }) {
  const config = events[event];
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const busy = useRef(false);

  useEffect(() => {
    let active = true;
    void requestPreference(config.endpoint).then((value) => {
      if (active) { setEnabled(value); setError(''); }
    }).catch(() => {
      if (active) setError('Could not load this notification preference.');
    });
    return () => { active = false; };
  }, [attempt, config.endpoint]);

  async function update(value: boolean) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      setEnabled(await requestPreference(config.endpoint, value));
    } catch {
      setError('Could not save this notification preference. Refresh to check its current value.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <section className="notification-preferences" aria-label={config.title}>
      <div>
        <h2>{config.title}</h2>
        <p>Choose whether to receive these notifications.</p>
      </div>
      {enabled !== null ? (
        <div className="notification-preference-list">
          <label>
            <span><strong>{config.label}</strong><small>{config.description}</small></span>
            <input type="checkbox" checked={enabled} disabled={saving} onChange={(event) => void update(event.currentTarget.checked)} />
          </label>
        </div>
      ) : !error ? <p role="status">Loading preference...</p> : null}
      {saving ? <p role="status">Saving preference...</p> : null}
      {error ? <div role="alert"><p>{error}</p><button type="button" className="text-action" onClick={() => {
        setError(''); setEnabled(null); setAttempt((value) => value + 1);
      }}>Refresh preference</button></div> : null}
    </section>
  );
}

import { invoke } from '@tauri-apps/api/core';
import { useEffect, useRef, useState } from 'react';
import { readNotificationEventPreference } from '../../../packages/contracts/notification-event-preference';

const events = {
  mediaProcessing: { title: 'Video processing', description: 'When a private video finishes processing.' },
  accountSecurity: { title: 'Account security', description: 'When your password or email address changes.' },
} as const;

type NotificationEvent = keyof typeof events;

export function DesktopNotificationEventPreference({ event }: { event: NotificationEvent }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const busy = useRef(false);
  const active = useRef(false);
  const config = events[event];

  useEffect(() => {
    let current = true;
    active.current = true;
    void invoke<unknown>('desktop_get_notification_event_preference', { event }).then((response) => {
      const preference = readNotificationEventPreference(response);
      if (!preference) throw new Error('Invalid notification preference.');
      if (current) { setEnabled(preference.enabled); setError(''); }
    }).catch(() => {
      if (current) setError('Could not load this notification preference.');
    });
    return () => { current = false; active.current = false; };
  }, [event, attempt]);

  async function update(value: boolean) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      const response = await invoke<unknown>('desktop_update_notification_event_preference', { event, enabled: value });
      const preference = readNotificationEventPreference(response);
      if (!preference) throw new Error('Invalid notification preference.');
      if (active.current) setEnabled(preference.enabled);
    } catch {
      if (active.current) setError('Could not save this preference. Refresh to check its current value.');
    } finally {
      busy.current = false;
      if (active.current) setSaving(false);
    }
  }

  return <section className="desktop-notification-card" aria-label={config.title}>
    <header className="desktop-notification-heading"><div><h2>{config.title}</h2></div></header>
    {enabled !== null ? <div className="desktop-notification-preference-list"><label>
      <span><strong>{config.title} notifications</strong><small>{config.description}</small></span>
      <input type="checkbox" checked={enabled} disabled={saving} onChange={(change) => void update(change.currentTarget.checked)} />
    </label></div> : !error ? <p role="status">Loading preference…</p> : null}
    {saving && <p role="status">Saving preference…</p>}
    {error && <div role="alert"><p>{error}</p><button className="text-button" type="button" onClick={() => {
      setError(''); setEnabled(null); setAttempt((value) => value + 1);
    }}>Refresh preference</button></div>}
  </section>;
}

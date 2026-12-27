'use client';

import { useEffect, useRef, useState } from 'react';
import { readMediaProcessingNotificationPreference } from '../../../../../packages/contracts/media-processing-notification-preference';

const endpoint = '/api/notifications/media-processing-preference';

async function requestPreference(enabled?: boolean) {
  const response = await fetch(endpoint, {
    method: enabled === undefined ? 'GET' : 'PATCH',
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
    ...(enabled === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ enabled }) }),
  });
  const preference = response.ok ? readMediaProcessingNotificationPreference(await response.json()) : null;
  if (!preference) throw new Error('Notification preference could not be saved or loaded.');
  return preference.enabled;
}

export function MediaProcessingNotificationPreference() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const busy = useRef(false);

  useEffect(() => {
    let active = true;
    void requestPreference().then((value) => {
      if (active) { setEnabled(value); setError(''); }
    }).catch(() => {
      if (active) setError('Could not load video notification preferences.');
    });
    return () => { active = false; };
  }, [attempt]);

  async function update(value: boolean) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      setEnabled(await requestPreference(value));
    } catch {
      setError('Could not save the video notification preference. Refresh to check its current value.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <section className="notification-preferences" aria-labelledby="media-notification-preference-title">
      <div>
        <h2 id="media-notification-preference-title">Video processing</h2>
        <p>Choose whether to receive a notification when your video is ready.</p>
      </div>
      {enabled !== null ? (
        <div className="notification-preference-list">
          <label>
            <span><strong>Video processing complete</strong><small>When a video in your library is ready</small></span>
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

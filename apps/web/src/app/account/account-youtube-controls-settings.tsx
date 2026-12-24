'use client';

import { useState } from 'react';
import { AuthRequestError, type YouTubeControlsMode } from '../auth-client';
import { saveYouTubeControlsPreference } from '../media-playback/youtube-controls-preference';

const options: { mode: YouTubeControlsMode; label: string }[] = [
  { mode: 'watch', label: 'Watch controls' },
  { mode: 'native', label: 'Native YouTube controls' },
];

export function AccountYouTubeControlsSettings({
  initialMode,
  onSessionExpired,
}: {
  initialMode: YouTubeControlsMode;
  onSessionExpired(): void;
}) {
  const [mode, setMode] = useState(initialMode);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  async function updateMode(next: YouTubeControlsMode) {
    if (saving || next === mode) return;
    const previousMode = mode;
    setMode(next);
    setSaving(true);
    setMessage('');
    setFailed(false);
    try {
      const saved = await saveYouTubeControlsPreference(next);
      setMode(saved);
      setMessage('YouTube controls preference updated.');
    } catch (error) {
      setMode(previousMode);
      setFailed(true);
      if (error instanceof AuthRequestError && error.status === 401) {
        onSessionExpired();
        return;
      }
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not update this setting. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="account-edit-form" aria-labelledby="youtube-controls-title">
      <h3 id="youtube-controls-title">YouTube controls</h3>
      <div className="form-field">
        <label htmlFor="accountYoutubeControlsMode">Player controls</label>
        <select
          className="button-secondary"
          id="accountYoutubeControlsMode"
          value={mode}
          disabled={saving}
          onChange={(event) => void updateMode(event.currentTarget.value as YouTubeControlsMode)}
        >
          {options.map((option) => (
            <option key={option.mode} value={option.mode}>
              {option.label}
            </option>
          ))}
        </select>
        <span className="field-hint">
          Watch controls use only the room's synchronized buttons. Native YouTube controls add YouTube's own control
          bar so you can choose quality and captions in the player. Your choice applies to every YouTube video in
          every room until you change it.
        </span>
      </div>
      {message ? (
        <p className={failed ? 'form-message form-message-error' : 'form-message'} role={failed ? 'alert' : 'status'}>
          {message}
        </p>
      ) : null}
      {saving ? (
        <p className="fine-print" role="status">
          Saving YouTube controls preference.
        </p>
      ) : null}
    </section>
  );
}

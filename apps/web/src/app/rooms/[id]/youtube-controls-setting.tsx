'use client';
import { ThemeSelect } from '../../ui/theme-select';


import { useState } from 'react';
import { AuthRequestError, type YouTubeControlsMode } from '../../auth-client';
import { saveYouTubeControlsPreference } from '../../media-playback/youtube-controls-preference';

export function YouTubeControlsSetting({ mode }: { mode: YouTubeControlsMode }) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ text: '', failed: false });

  async function changeMode(next: YouTubeControlsMode) {
    if (saving || next === mode) return;
    setSaving(true);
    setMessage({ text: '', failed: false });
    try {
      await saveYouTubeControlsPreference(next);
      setMessage({ text: 'YouTube controls updated. The player reloads at the room position.', failed: false });
    } catch (error) {
      setMessage({
        text: error instanceof AuthRequestError ? error.message : 'Could not update YouTube controls. Try again.',
        failed: true,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="youtube-controls-setting">
      <div className="form-field">
        <label htmlFor="player-youtube-controls-mode">YouTube controls</label>
        <ThemeSelect
          id="player-youtube-controls-mode"
          value={mode}
          disabled={saving}
          onChange={(event) => void changeMode(event.currentTarget.value as YouTubeControlsMode)}
        >
          <option value="watch">Watch controls</option>
          <option value="native">Watch and YouTube controls</option>
          <option value="youtube">YouTube controls only</option>
        </ThemeSelect>
        <span className="field-hint">
          Choose which controls to show. YouTube controls include quality and captions. Saved to your account for every
          YouTube video.
        </span>
      </div>
      {message.text ? (
        <p className={message.failed ? 'form-message form-message-error' : 'fine-print'} role={message.failed ? 'alert' : 'status'}>
          {message.text}
        </p>
      ) : null}
      {saving ? (
        <p className="fine-print" role="status">
          Saving YouTube controls.
        </p>
      ) : null}
    </div>
  );
}

'use client';

import { saveWebAudioOnlyPreference, useWebAudioOnlyPreference } from '../media-playback/web-audio-only-preference';
import { useState } from 'react';

export function AccountAudioOnlySetting() {
  const enabled = useWebAudioOnlyPreference();
  const [error, setError] = useState('');
  return (
    <section className="account-edit-form" aria-labelledby="audio-only-title">
      <h3 id="audio-only-title">Audio-only playback</h3>
      <label>
        <input type="checkbox" checked={enabled} onChange={(event) => {
          setError(saveWebAudioOnlyPreference(event.currentTarget.checked) ? '' : 'Browser storage is unavailable.');
        }} />
        Prefer audio only on this browser
      </label>
      <p className="field-hint">Applies when Watch provides a separate audio playlist. Other sources keep their normal playback. You can override it in player quality settings.</p>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

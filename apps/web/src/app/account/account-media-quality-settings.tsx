'use client';

import { useState } from 'react';
import { AuthRequestError, authRequest, readAccountSettings, type DataSaverMode } from '../auth-client';

const dataSaverOptions: { mode: DataSaverMode; label: string }[] = [
  { mode: 'auto', label: 'Automatic' },
  { mode: 'high', label: 'High quality' },
  { mode: 'balanced', label: 'Balanced' },
  { mode: 'data-saver', label: 'Data Saver' },
  { mode: 'extreme', label: 'Extreme Data Saver' },
];

export function AccountMediaQualitySettings({
  initialMode,
  onSessionExpired,
}: {
  initialMode: DataSaverMode;
  onSessionExpired(): void;
}) {
  const [dataSaverMode, setDataSaverMode] = useState(initialMode);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  async function updateMode(mode: DataSaverMode) {
    if (saving || mode === dataSaverMode) return;
    const previousMode = dataSaverMode;
    setDataSaverMode(mode);
    setSaving(true);
    setMessage('');
    try {
      const result = await authRequest('settings', 'PATCH', { dataSaverMode: mode });
      const settings = readAccountSettings(result);
      if (!settings) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      setDataSaverMode(settings.dataSaverMode);
      setMessage('Media quality preference updated.');
    } catch (error) {
      setDataSaverMode(previousMode);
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
    <section className="account-edit-form" aria-labelledby="data-saver-title">
      <h3 id="data-saver-title">Media data use</h3>
      <div className="form-field">
        <label htmlFor="dataSaverMode">Default video quality</label>
        <select
          className="button-secondary"
          id="dataSaverMode"
          value={dataSaverMode}
          disabled={saving}
          onChange={(event) => void updateMode(event.currentTarget.value as DataSaverMode)}
        >
          {dataSaverOptions.map(({ mode, label }) => (
            <option key={mode} value={mode}>
              {label}
            </option>
          ))}
        </select>
        <span className="field-hint">
          Sets the default for HLS video, camera and screen sharing. You can change camera and sharing quality in each
          room. HLS uses the closest available quality unless your browser manages it.
        </span>
      </div>
      {message ? (
        <p
          className={
            message === 'Media quality preference updated.' ? 'form-message' : 'form-message form-message-error'
          }
          role={message === 'Media quality preference updated.' ? 'status' : 'alert'}
        >
          {message}
        </p>
      ) : null}
      {saving ? (
        <p className="fine-print" role="status">
          Saving playback preference…
        </p>
      ) : null}
    </section>
  );
}

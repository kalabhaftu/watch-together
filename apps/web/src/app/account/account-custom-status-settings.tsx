'use client';

import { useState, type FormEvent } from 'react';
import { AuthRequestError, authRequest, readAccountSettings } from '../auth-client';

export function AccountCustomStatusSettings({
  initialStatus,
  onSessionExpired,
}: {
  initialStatus: string | null;
  onSessionExpired(): void;
}) {
  const [customStatus, setCustomStatus] = useState(initialStatus ?? '');
  const [savedCustomStatus, setSavedCustomStatus] = useState(initialStatus);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  async function saveStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await updateStatus(customStatus.trim() || null);
  }

  async function updateStatus(value: string | null) {
    if (saving || value === savedCustomStatus) return;
    setSaving(true);
    setMessage('');
    try {
      const result = await authRequest('settings', 'PATCH', { customStatus: value });
      const settings = readAccountSettings(result);
      if (!settings) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      setCustomStatus(settings.customStatus ?? '');
      setSavedCustomStatus(settings.customStatus);
      setMessage(value === null ? 'Custom status cleared.' : 'Custom status updated.');
    } catch (error) {
      if (error instanceof AuthRequestError && error.status === 401) {
        onSessionExpired();
        return;
      }
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not update your status. Try again.');
    } finally {
      setSaving(false);
    }
  }

  function editStatus(value: string) {
    const sanitized = value.replace(/[\u0000-\u001f\u007f]/gu, '');
    setCustomStatus(Array.from(sanitized).slice(0, 80).join(''));
  }

  return (
    <form className="account-edit-form" onSubmit={saveStatus}>
      <h3 id="custom-status-title">Custom status</h3>
      <div className="form-field">
        <label htmlFor="customStatus">Status message</label>
        <input
          id="customStatus"
          type="text"
          autoComplete="off"
          maxLength={160}
          aria-describedby="customStatusHint customStatusCount"
          value={customStatus}
          onChange={(event) => editStatus(event.currentTarget.value)}
        />
        <span className="field-hint" id="customStatusHint">
          Up to 80 characters. Friends and room members can see your status when presence is on.
        </span>
        <span className="field-hint" id="customStatusCount" aria-live="polite">
          {Array.from(customStatus).length} / 80
        </span>
      </div>
      {message ? (
        <p
          className={
            message === 'Custom status updated.' || message === 'Custom status cleared.'
              ? 'form-message'
              : 'form-message form-message-error'
          }
          role={message === 'Custom status updated.' || message === 'Custom status cleared.' ? 'status' : 'alert'}
        >
          {message}
        </p>
      ) : null}
      <div className="account-setting-actions">
        <button
          className="button-primary"
          type="submit"
          disabled={saving || customStatus.trim() === (savedCustomStatus ?? '')}
        >
          {saving ? 'Saving…' : 'Save status'}
        </button>
        <button
          className="button-secondary"
          type="button"
          onClick={() => void updateStatus(null)}
          disabled={saving || savedCustomStatus === null}
        >
          Clear status
        </button>
      </div>
      {saving ? (
        <p className="fine-print" role="status">
          Saving custom status…
        </p>
      ) : null}
    </form>
  );
}

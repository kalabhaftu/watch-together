'use client';

import { useState, type FormEvent } from 'react';
import { AuthRequestError, authRequest } from '../auth-client';
import { PasswordInput } from '../login/password-input';

export function AccountEmailChangePanel({ currentEmail }: { currentEmail: string }) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  async function requestChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const email = String(values.get('email') ?? '').trim().toLowerCase();
    const currentPassword = String(values.get('currentPassword') ?? '');
    setMessage('');
    setFailed(false);
    if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !currentPassword || new TextEncoder().encode(currentPassword).byteLength > 1024) {
      setFailed(true);
      setMessage('Enter a valid email address and your current password.');
      return;
    }
    if (email === currentEmail.trim().toLowerCase()) {
      setFailed(true);
      setMessage('Enter a different email address.');
      return;
    }
    setSaving(true);
    try {
      await authRequest('request-email-change', 'POST', { email, currentPassword });
      form.reset();
      setMessage('If the request can be completed, a confirmation link will be sent to the new address.');
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not request an email change. Try again.');
    } finally {
      const password = form.elements.namedItem('currentPassword');
      if (password instanceof HTMLInputElement) password.value = '';
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="account-email-change-title">
      <h2 id="account-email-change-title">Change email</h2>
      <p className="field-hint">Confirm the new address using the link sent to it. Completing the change signs out all sessions.</p>
      <form className="account-edit-form" onSubmit={(event) => void requestChange(event)}>
        <div className="form-field">
          <label htmlFor="account-new-email">New email address</label>
          <input id="account-new-email" name="email" type="email" autoComplete="email" maxLength={320} required />
        </div>
        <div className="form-field">
          <label htmlFor="account-email-current-password">Current password</label>
          <PasswordInput label="current password" id="account-email-current-password" name="currentPassword"
            autoComplete="current-password" maxLength={1024} required />
        </div>
        {message ? <p className={`form-message${failed ? ' form-message-error' : ''}`} role={failed ? 'alert' : 'status'}>{message}</p> : null}
        <button className="button-primary" type="submit" disabled={saving}>{saving ? 'Requesting…' : 'Send confirmation link'}</button>
      </form>
    </section>
  );
}

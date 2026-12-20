'use client';
import { HugeiconsIcon } from '@hugeicons/react';
import { Tick02Icon } from '@hugeicons/core-free-icons';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { PasswordInput } from '../login/password-input';
import { AuthRequestError, authRequest } from '../auth-client';

export function PasswordResetForm({ token }: { token: string }) {
  const [saving, setSaving] = useState(false);
  const [complete, setComplete] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password') ?? '');
    const confirmation = String(form.get('confirmation') ?? '');
    if (Array.from(password).length < 12) {
      event.currentTarget.querySelector<HTMLInputElement>('input[name=password]')?.focus();
      setMessage('Use at least 12 characters for your password.');
      return;
    }
    if (new TextEncoder().encode(password).byteLength > 1024) {
      event.currentTarget.querySelector<HTMLInputElement>('input[name=password]')?.focus();
      setMessage('Choose a shorter password. The limit is 1,024 bytes.');
      return;
    }
    if (password !== confirmation) {
      event.currentTarget.querySelector<HTMLInputElement>('input[name=confirmation]')?.focus();
      setMessage('Enter the same password in both fields.');
      return;
    }

    setSaving(true);
    try {
      await authRequest('reset-password', 'POST', { token, password });
      setComplete(true);
    } catch (error) {
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not update the password. Try again.');
    } finally {
      setSaving(false);
    }
  }

  if (complete) {
    return (
      <div className="auth-result" role="status" aria-live="polite">
        <HugeiconsIcon icon={Tick02Icon} size={18} aria-hidden />
        <h2>Password updated</h2>
        <p>You can now sign in with your new password. Other active sessions have been signed out.</p>
        <Link className="button-primary auth-action-link" href="/login">
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <form className="auth-form" onSubmit={submit} aria-describedby={message ? 'password-reset-message' : undefined}>
      <div className="form-field">
        <label htmlFor="new-password">New password</label>
        <PasswordInput
          label="password"
          id="new-password"
          name="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={1024}
          required
          aria-describedby="password-hint"
        />
        <span id="password-hint" className="field-hint">
          Use at least 12 characters.
        </span>
      </div>
      <div className="form-field">
        <label htmlFor="confirm-password">Confirm new password</label>
        <PasswordInput
          label="password confirmation"
          id="confirm-password"
          name="confirmation"
          autoComplete="new-password"
          minLength={12}
          maxLength={1024}
          required
        />
      </div>
      {message ? (
        <p className="form-message form-message-error" id="password-reset-message" role="alert">
          {message}
        </p>
      ) : null}
      <button className="button-primary" type="submit" disabled={saving}>
        {saving ? 'Updating password…' : 'Update password'}
      </button>
    </form>
  );
}

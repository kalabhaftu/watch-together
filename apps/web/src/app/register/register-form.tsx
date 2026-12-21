'use client';
import { HugeiconsIcon } from '@hugeicons/react';
import { Mail01Icon } from '@hugeicons/core-free-icons';

import { useState, type FormEvent } from 'react';
import { PasswordInput } from '../login/password-input';
import { AuthRequestError, authRequest, readVerificationUrl } from '../auth-client';

type Submission = 'idle' | 'sending' | 'sent';

function safeLocalVerificationPath(value: string | null): string | null {
  if (!value) return null;
  try {
    const link = new URL(value, window.location.origin);
    if (link.origin !== window.location.origin || link.pathname !== '/verify' || link.search) return null;
    const token = new URLSearchParams(link.hash.slice(1)).get('token');
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    return `${link.pathname}#token=${encodeURIComponent(token)}`;
  } catch {
    return null;
  }
}

export function RegisterForm() {
  const [submission, setSubmission] = useState<Submission>('idle');
  const [invalidField, setInvalidField] = useState('');
  const [message, setMessage] = useState('');
  const [verificationPath, setVerificationPath] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    setVerificationPath(null);

    const element = event.currentTarget;
    setInvalidField('');
    function fail(name: string, description: string) {
      setInvalidField(name);
      setMessage(description);
      const field = element.elements.namedItem(name);
      if (field instanceof HTMLInputElement) field.focus();
    }
    const form = new FormData(element);
    const displayName = String(form.get('displayName') ?? '').trim();
    const username = String(form.get('username') ?? '')
      .trim()
      .toLowerCase();
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    const confirmation = String(form.get('confirmation') ?? '');

    if (!displayName || displayName.length > 50)
      return fail('displayName', 'Enter a display name with up to 50 characters.');
    if (!/^[a-z0-9_]{3,24}$/.test(username)) return fail('username', 'Use 3–24 letters, numbers or underscores.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('email', 'Enter your full email address.');
    if (new TextEncoder().encode(password).byteLength > 1024)
      return fail('password', 'Choose a shorter password. The limit is 1,024 bytes.');
    if (Array.from(password).length < 12) return fail('password', 'Use at least 12 characters.');
    if (password !== confirmation) return fail('confirmation', 'Enter the same password in both fields.');
    setSubmission('sending');
    try {
      const result = await authRequest('register', 'POST', { displayName, username, email, password });
      const link = safeLocalVerificationPath(readVerificationUrl(result));
      setVerificationPath(link);
      setSubmission('sent');
      setMessage('If this address is available, we’ll send you a verification link.');
    } catch (error) {
      setSubmission('idle');
      if (error instanceof AuthRequestError && error.status === 409)
        return fail('username', 'That username is taken. Try another.');
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not create the account. Try again.');
    }
  }

  function errorFor(name: string) {
    return invalidField === name ? (
      <p className="form-message form-message-error" id="register-error" role="alert">
        {message}
      </p>
    ) : null;
  }
  function fieldProps(name: string, hint?: string) {
    const invalid = invalidField === name;
    return {
      'aria-invalid': invalid || undefined,
      'aria-describedby': invalid ? 'register-error' : hint,
      onInput: () => {
        if (invalid) {
          setInvalidField('');
          setMessage('');
        }
      },
    };
  }
  return submission === 'sent' ? (
    <div className="auth-result" role="status" aria-live="polite">
      <HugeiconsIcon icon={Mail01Icon} size={32} aria-hidden />
      <h2>{verificationPath ? 'Verify your email' : 'Check your email'}</h2>
      {!verificationPath && <p>{message}</p>}
      {verificationPath ? (
        <a className="button-primary auth-action-link" href={verificationPath}>
          Verify email locally
        </a>
      ) : null}
    </div>
  ) : (
    <form
      className="auth-form"
      onSubmit={submit}
      aria-describedby={message && !invalidField ? 'register-message' : undefined}
    >
      <div className="form-field">
        <label htmlFor="displayName">Display name</label>
        <input
          id="displayName"
          {...fieldProps('displayName')}
          name="displayName"
          autoComplete="name"
          maxLength={50}
          required
        />
        {errorFor('displayName')}
      </div>
      <div className="form-field">
        <label htmlFor="username">Username</label>
        <input
          id="username"
          {...fieldProps('username', 'username-hint')}
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          minLength={3}
          maxLength={24}
          pattern="[A-Za-z0-9_]{3,24}"
          required
        />
        <span className="field-hint" id="username-hint">
          3–24 letters, numbers, or underscores.
        </span>
        {errorFor('username')}
      </div>
      <div className="form-field">
        <label htmlFor="email">Email address</label>
        <input
          id="email"
          {...fieldProps('email')}
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={320}
          required
        />
        {errorFor('email')}
      </div>
      <div className="form-field">
        <label htmlFor="password">Password</label>
        <PasswordInput
          label="password"
          id="password"
          {...fieldProps('password', 'password-hint')}
          name="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={1024}
          required
        />
        <span id="password-hint" className="field-hint">
          At least 12 characters.
        </span>
        {errorFor('password')}
      </div>
      <div className="form-field">
        <label htmlFor="confirmation">Confirm password</label>
        <PasswordInput
          label="password confirmation"
          id="confirmation"
          {...fieldProps('confirmation')}
          name="confirmation"
          autoComplete="new-password"
          minLength={12}
          maxLength={1024}
          required
        />
        {errorFor('confirmation')}
      </div>
      {message && !invalidField ? (
        <p className="form-message form-message-error" id="register-message" role="alert">
          {message}
        </p>
      ) : null}
      <button className="button-primary" type="submit" disabled={submission === 'sending'}>
        {submission === 'sending' ? 'Creating account…' : 'Create account'}
      </button>
    </form>
  );
}

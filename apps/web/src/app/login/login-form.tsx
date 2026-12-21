'use client';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon, Mail01Icon, Link01Icon } from '@hugeicons/core-free-icons';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ResendVerification } from '../verify/resend-verification';
import { PasswordInput } from './password-input';
import { AuthRequestError, authRequest } from '../auth-client';

const returnPages = new Set([
  '/',
  '/account',
  '/discover',
  '/friends',
  '/join',
  '/media-library',
  '/messages',
  '/notifications',
  '/rooms',
  '/watch-history',
  '/watchlist',
]);

function safeNextPath(): string {
  const requested = new URLSearchParams(window.location.search).get('next');
  if (!requested) return '/account';
  try {
    const next = new URL(requested, window.location.origin);
    if (
      next.origin === window.location.origin &&
      (returnPages.has(next.pathname) || /^\/(?:rooms|media-library\/playback)\/[\w-]+$/.test(next.pathname))
    ) {
      return `${next.pathname}${next.search}`;
    }
  } catch {
    // Use the account page for invalid or external targets.
  }
  return '/account';
}

export function LoginForm({ onSignedIn }: { onSignedIn?: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [showResend, setShowResend] = useState(false);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');

    try {
      await authRequest('login', 'POST', { email, password });
      window.dispatchEvent(new Event('watch:viewer-change'));
      if (onSignedIn) {
        onSignedIn();
        return;
      }
      router.replace(safeNextPath());
      router.refresh();
    } catch (error) {
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not sign in. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form
        className="auth-form"
        onSubmit={login}
        onInput={() => {
          if (message) setMessage('');
        }}
        aria-describedby={message ? 'login-message' : undefined}
      >
        <div className="form-field">
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            spellCheck={false}
            autoCapitalize="none"
            maxLength={320}
            required
          />
        </div>
        <div className="form-field">
          <div className="label-row">
            <label htmlFor="password">Password</label>
            <Link className="text-button" href="/reset-password">
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            label="password"
            id="password"
            name="password"
            autoComplete="current-password"
            maxLength={1024}
            required
          />
        </div>
        {message ? (
          <p className="form-message form-message-error" id="login-message" role="alert">
            {message}
          </p>
        ) : null}
        <button className="button-primary" type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'} <HugeiconsIcon icon={ArrowRight01Icon} size={18} aria-hidden />
        </button>
      </form>

      <button
        className="auth-extra"
        aria-expanded={showResend}
        type="button"
        onClick={() => setShowResend((value) => !value)}
      >
        <HugeiconsIcon icon={Mail01Icon} size={18} aria-hidden />{' '}
        {showResend ? 'Close verification form' : 'Resend verification email'}
      </button>
      {showResend ? <ResendVerification /> : null}
      {!onSignedIn ? (
        <Link className="auth-extra" href="/join">
          <HugeiconsIcon icon={Link01Icon} size={18} aria-hidden />
          Join with an invitation
        </Link>
      ) : null}
    </>
  );
}

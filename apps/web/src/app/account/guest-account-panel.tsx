'use client';

import { UserCircleIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useState, type FormEvent } from 'react';
import { AuthRequestError, authRequest, readPublicUser, readVerificationUrl, type PublicUser } from '../auth-client';
import { ResendVerification } from '../verify/resend-verification';
import { clearAccountOutboxesOnThisDevice } from './account-deletion-local-data';

type GuestAccountPanelProps = {
  user: PublicUser;
  onUserChange(user: PublicUser): void;
  onSessionExpired(): void;
};

export function GuestAccountPanel({ user, onUserChange, onSessionExpired }: GuestAccountPanelProps) {
  const [upgrading, setUpgrading] = useState(false);
  const [upgradeError, setUpgradeError] = useState('');
  const [verificationUrl, setVerificationUrl] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState('');
  const [mustTransfer, setMustTransfer] = useState(false);

  if (!user.isGuest) {
    return (
      <section className="auth-result" aria-labelledby="guest-account-pending-title">
        <h2 id="guest-account-pending-title">Verify your email</h2>
        <p>
          We sent a verification link to <strong>{user.email}</strong>. Your rooms, memberships, history and watchlist
          stay on this account while it is pending.
        </p>
        {verificationUrl ? (
          <a className="button-primary auth-action-link" href={verificationUrl}>
            Verify email locally
          </a>
        ) : null}
        <ResendVerification />
      </section>
    );
  }

  async function upgrade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (upgrading) return;
    setUpgrading(true);
    setUpgradeError('');
    const form = new FormData(event.currentTarget);
    const email = String(form.get('upgradeEmail') ?? '').trim();
    const password = String(form.get('upgradePassword') ?? '');
    try {
      const result = await authRequest('guest', 'PATCH', { email, password });
      const updated = readPublicUser(result);
      if (!updated) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      setVerificationUrl(readVerificationUrl(result));
      onUserChange(updated);
    } catch (cause) {
      if (cause instanceof AuthRequestError && cause.status === 401) {
        onSessionExpired();
        return;
      }
      setUpgradeError(cause instanceof AuthRequestError ? cause.message : 'Could not upgrade the guest account. Try again.');
    } finally {
      setUpgrading(false);
    }
  }

  async function clear() {
    if (
      clearing ||
      !window.confirm(
        "Permanently clear this guest account? You'll lose your profile, library, watchlist and history. Empty rooms you own may be deleted. Shared messages remain. This can't be undone.",
      )
    )
      return;
    setClearing(true);
    setClearError('');
    setMustTransfer(false);
    try {
      await authRequest('guest', 'DELETE', { accountId: user.id });
    } catch (cause) {
      setClearing(false);
      if (cause instanceof AuthRequestError && cause.status === 401) {
        onSessionExpired();
        return;
      }
      setMustTransfer(
        cause instanceof AuthRequestError && cause.status === 409 && cause.message.includes('Transfer ownership'),
      );
      setClearError(cause instanceof AuthRequestError ? cause.message : 'Could not clear the account. Try again.');
      return;
    }
    const cleaned = await clearAccountOutboxesOnThisDevice(user.id).catch(() => false);
    window.location.replace(cleaned ? '/login' : '/account/deleted?localCleanup=incomplete');
  }

  return (
    <>
      <section className="auth-result" aria-labelledby="guest-account-upgrade-title">
        <HugeiconsIcon icon={UserCircleIcon} size={32} aria-hidden />
        <h2 id="guest-account-upgrade-title">Guest account</h2>
        <p>
          You&apos;re using a temporary guest account. Add an email and password to keep your rooms, memberships,
          history and watchlist when you verify the address.
        </p>
        <form className="auth-form" onSubmit={upgrade} aria-describedby={upgradeError ? 'guest-upgrade-error' : undefined}>
          <div className="form-field">
            <label htmlFor="guestUpgradeEmail">Email address</label>
            <input
              id="guestUpgradeEmail"
              name="upgradeEmail"
              type="email"
              autoComplete="email"
              spellCheck={false}
              autoCapitalize="none"
              maxLength={320}
              required
            />
          </div>
          <div className="form-field">
            <label htmlFor="guestUpgradePassword">New password</label>
            <input
              id="guestUpgradePassword"
              name="upgradePassword"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={1024}
              required
            />
            <span className="field-hint">Use at least 12 characters.</span>
          </div>
          {upgradeError ? (
            <p className="form-message form-message-error" role="alert" id="guest-upgrade-error">
              {upgradeError}
            </p>
          ) : null}
          <button className="button-primary" type="submit" disabled={upgrading}>
            {upgrading ? 'Saving.' : 'Upgrade guest account'}
          </button>
        </form>
      </section>
      <section className="auth-result" aria-labelledby="guest-account-title">
        <h2 id="guest-account-title">Clear guest account</h2>
        <p>
          Guest accounts expire 30 days after creation, or sooner if you clear browser cookies. They can&apos;t be
          recovered. Clearing removes this account, its private data and empty unused rooms you own.
        </p>
        <button className="button-secondary" type="button" disabled={clearing} onClick={() => void clear()}>
          {clearing ? 'Clearing account.' : 'Clear account and switch to sign-in'}
        </button>
        {clearError && (
          <p className="form-message form-message-error" role="alert">
            {clearError}
          </p>
        )}
        {mustTransfer && (
          <a className="text-action" href="/rooms">
            Manage room ownership
          </a>
        )}
      </section>
    </>
  );
}

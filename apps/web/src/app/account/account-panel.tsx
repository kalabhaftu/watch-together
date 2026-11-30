'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AuthRequestError, authRequest, readPublicUser, type PublicUser } from '../auth-client';

type AccountState = 'loading' | 'signed-in' | 'signed-out' | 'unavailable';

export function AccountPanel() {
  const router = useRouter();
  const [state, setState] = useState<AccountState>('loading');
  const [user, setUser] = useState<PublicUser | null>(null);
  const [message, setMessage] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  const loadAccount = useCallback(async () => {
    setState('loading');
    setMessage('');
    try {
      const result = await authRequest('me', 'GET');
      const currentUser = readPublicUser(result);
      if (!currentUser) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      setUser(currentUser);
      setState('signed-in');
    } catch (error) {
      setUser(null);
      if (error instanceof AuthRequestError && error.status === 401) {
        setState('signed-out');
        return;
      }
      setState('unavailable');
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not load this account. Try again.');
    }
  }, []);

  useEffect(() => { void loadAccount(); }, [loadAccount]);

  async function signOut() {
    setSigningOut(true);
    setMessage('');
    try {
      await authRequest('logout', 'POST');
      setUser(null);
      setState('signed-out');
      router.refresh();
    } catch (error) {
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not sign out. Try again.');
    } finally {
      setSigningOut(false);
    }
  }

  if (state === 'loading') return <p className="auth-status" role="status" aria-live="polite">Loading your account…</p>;

  if (state === 'signed-out') {
    return (
      <div className="auth-result">
        <h2>You’re not signed in</h2>
        <p>Sign in to view the profile connected to this browser.</p>
        <Link className="button-primary auth-action-link" href="/login">Sign in</Link>
        <p className="fine-print">New here? <Link href="/register">Create a free account</Link>.</p>
      </div>
    );
  }

  if (state === 'unavailable' || !user) {
    return (
      <div className="auth-result" role="status">
        <h2>Account service unavailable</h2>
        <p>{message || 'Could not load your account.'}</p>
        <button className="button-secondary" type="button" onClick={() => void loadAccount()}>Try again</button>
      </div>
    );
  }

  return (
    <div className="account-profile">
      <div className="profile-avatar" aria-hidden="true">{user.profile.displayName.slice(0, 1).toUpperCase()}</div>
      <h2>{user.profile.displayName}</h2>
      <p className="profile-handle">@{user.profile.username}</p>
      <dl className="profile-details">
        <div><dt>Email</dt><dd>{user.email}</dd></div>
        <div><dt>Verification</dt><dd>{user.emailVerifiedAt ? 'Verified' : 'Pending'}</dd></div>
      </dl>
      {user.profile.bio ? <p className="profile-bio">{user.profile.bio}</p> : null}
      {message ? <p className="form-message form-message-error" role="alert">{message}</p> : null}
      <button className="button-secondary" type="button" onClick={() => void signOut()} disabled={signingOut}>
        {signingOut ? 'Signing out…' : 'Sign out'}
      </button>
      <p className="fine-print">Profile editing is not available yet. <Link href="/">See what is in development</Link>.</p>
    </div>
  );
}

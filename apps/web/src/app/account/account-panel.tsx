'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AuthRequestError, authRequest, readPresenceSettings, readPublicUser, type PublicUser } from '../auth-client';

type AccountState = 'loading' | 'signed-in' | 'signed-out' | 'unavailable';

export function AccountPanel() {
  const router = useRouter();
  const [state, setState] = useState<AccountState>('loading');
  const [user, setUser] = useState<PublicUser | null>(null);
  const [message, setMessage] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [saving, setSaving] = useState(false);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPresenceToFriends, setShowPresenceToFriends] = useState<boolean | null>(null);
  const [savingPresence, setSavingPresence] = useState(false);
  const [presenceMessage, setPresenceMessage] = useState('');

  const loadAccount = useCallback(async () => {
    setState('loading');
    setMessage('');
    setPresenceMessage('');
    try {
      const result = await authRequest('me', 'GET');
      const currentUser = readPublicUser(result);
      if (!currentUser) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      const settingsResult = await authRequest('settings', 'GET');
      const settings = readPresenceSettings(settingsResult);
      if (!settings) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      setUser(currentUser);
      setUsername(currentUser.profile.username);
      setDisplayName(currentUser.profile.displayName);
      setShowPresenceToFriends(settings.showPresenceToFriends);
      setState('signed-in');
    } catch (error) {
      setUser(null);
      setShowPresenceToFriends(null);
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
      setShowPresenceToFriends(null);
      setState('signed-out');
      router.refresh();
    } catch (error) {
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not sign out. Try again.');
    } finally {
      setSigningOut(false);
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || saving) return;
    setSaving(true);
    setMessage('');
    try {
      const result = await authRequest('profile', 'PATCH', {
        username: username.trim(),
        displayName: displayName.trim(),
      });
      const updatedUser = readPublicUser(result);
      if (!updatedUser) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      setUser(updatedUser);
      setUsername(updatedUser.profile.username);
      setDisplayName(updatedUser.profile.displayName);
      setMessage('Profile updated.');
    } catch (error) {
      if (error instanceof AuthRequestError && error.status === 401) {
        setUser(null);
        setState('signed-out');
        return;
      }
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not update your profile. Try again.');
    } finally {
      setSaving(false);
    }
  }

  async function savePresenceVisibility(showToFriends: boolean) {
    if (!user || savingPresence || showPresenceToFriends === null || showToFriends === showPresenceToFriends) return;
    setSavingPresence(true);
    setPresenceMessage('');
    try {
      const result = await authRequest('settings', 'PATCH', { showPresenceToFriends: showToFriends });
      const settings = readPresenceSettings(result);
      if (!settings) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      setShowPresenceToFriends(settings.showPresenceToFriends);
      setPresenceMessage('Presence visibility updated.');
    } catch (error) {
      if (error instanceof AuthRequestError && error.status === 401) {
        setUser(null);
        setShowPresenceToFriends(null);
        setState('signed-out');
        return;
      }
      setPresenceMessage(error instanceof AuthRequestError ? error.message : 'Could not update this setting. Try again.');
    } finally {
      setSavingPresence(false);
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
      <form className="account-edit-form" onSubmit={saveProfile}>
        <div className="form-field">
          <label htmlFor="profileDisplayName">Display name</label>
          <input
            id="profileDisplayName"
            autoComplete="name"
            maxLength={50}
            required
            value={displayName}
            onChange={(event) => setDisplayName(event.currentTarget.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor="profileUsername">Username</label>
          <input
            id="profileUsername"
            autoComplete="username"
            minLength={3}
            maxLength={24}
            pattern="[A-Za-z0-9_]{3,24}"
            required
            value={username}
            onChange={(event) => setUsername(event.currentTarget.value)}
          />
          <span className="field-hint">3–24 letters, numbers, or underscores. Usernames are case-insensitive.</span>
        </div>
        {message ? <p className={message === 'Profile updated.' ? 'form-message' : 'form-message form-message-error'} role={message === 'Profile updated.' ? 'status' : 'alert'}>{message}</p> : null}
        <button className="button-primary" type="submit" disabled={saving || (username.trim() === user.profile.username && displayName.trim() === user.profile.displayName)}>
          {saving ? 'Saving…' : 'Save profile'}
        </button>
      </form>
      <section className="account-edit-form" aria-labelledby="presence-privacy-title">
        <h3 id="presence-privacy-title">Presence privacy</h3>
        <div className="form-field">
          <div className="presence-toggle-row">
            <input
              className="presence-toggle-checkbox"
              id="showPresenceToFriends"
              type="checkbox"
              checked={showPresenceToFriends ?? false}
              disabled={savingPresence || showPresenceToFriends === null}
              onChange={(event) => void savePresenceVisibility(event.currentTarget.checked)}
            />
            <label htmlFor="showPresenceToFriends">Show when I’m online</label>
          </div>
          <span className="field-hint">When off, friends and people in your rooms won’t see your online or last-seen status. Your account and room access are unchanged.</span>
        </div>
        {presenceMessage ? (
          <p className={presenceMessage === 'Presence visibility updated.' ? 'form-message' : 'form-message form-message-error'} role={presenceMessage === 'Presence visibility updated.' ? 'status' : 'alert'}>
            {presenceMessage}
          </p>
        ) : null}
        {savingPresence ? <p className="fine-print" role="status">Saving presence setting…</p> : null}
      </section>
      <button className="button-secondary" type="button" onClick={() => void signOut()} disabled={signingOut}>
        {signingOut ? 'Signing out…' : 'Sign out'}
      </button>
    </div>
  );
}

'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AuthRequestError,
  authRequest,
  readAccountSettings,
  readPublicUser,
  type DataSaverMode,
  type PublicUser,
} from '../auth-client';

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
  const [customStatus, setCustomStatus] = useState('');
  const [savedCustomStatus, setSavedCustomStatus] = useState<string | null>(null);
  const [savingPresence, setSavingPresence] = useState(false);
  const [presenceMessage, setPresenceMessage] = useState('');
  const [dataSaverMode, setDataSaverMode] = useState<DataSaverMode>('auto');
  const [savingDataSaver, setSavingDataSaver] = useState(false);
  const [dataSaverMessage, setDataSaverMessage] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const loadAccount = useCallback(async () => {
    setState('loading');
    setMessage('');
    setPresenceMessage('');
    try {
      const result = await authRequest('me', 'GET');
      const currentUser = readPublicUser(result);
      if (!currentUser) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      const settingsResult = await authRequest('settings', 'GET');
      const settings = readAccountSettings(settingsResult);
      if (!settings) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      setUser(currentUser);
      setUsername(currentUser.profile.username);
      setDisplayName(currentUser.profile.displayName);
      setShowPresenceToFriends(settings.showPresenceToFriends);
      setCustomStatus(settings.customStatus ?? '');
      setSavedCustomStatus(settings.customStatus);
      setDataSaverMode(settings.dataSaverMode);
      setState('signed-in');
    } catch (error) {
      setUser(null);
      setShowPresenceToFriends(null);
      setDataSaverMode('auto');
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
      setCustomStatus('');
      setSavedCustomStatus(null);
      setDataSaverMode('auto');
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
      const settings = readAccountSettings(result);
      if (!settings) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      setShowPresenceToFriends(settings.showPresenceToFriends);
      setPresenceMessage('Presence visibility updated.');
    } catch (error) {
      if (error instanceof AuthRequestError && error.status === 401) {
        setUser(null);
        setShowPresenceToFriends(null);
        setDataSaverMode('auto');
        setCustomStatus('');
        setSavedCustomStatus(null);
        setState('signed-out');
        return;
      }
      setPresenceMessage(error instanceof AuthRequestError ? error.message : 'Could not update this setting. Try again.');
    } finally {
      setSavingPresence(false);
    }
  }

  async function saveDataSaverMode(mode: DataSaverMode) {
    if (!user || savingDataSaver || mode === dataSaverMode) return;
    const previousMode = dataSaverMode;
    setDataSaverMode(mode);
    setSavingDataSaver(true);
    setDataSaverMessage('');
    try {
      const result = await authRequest('settings', 'PATCH', { dataSaverMode: mode });
      const settings = readAccountSettings(result);
      if (!settings) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      setDataSaverMode(settings.dataSaverMode);
      setDataSaverMessage('Playback quality preference updated.');
    } catch (error) {
      setDataSaverMode(previousMode);
      if (error instanceof AuthRequestError && error.status === 401) {
        setUser(null);
        setShowPresenceToFriends(null);
        setCustomStatus('');
        setSavedCustomStatus(null);
        setDataSaverMode('auto');
        setState('signed-out');
        return;
      }
      setDataSaverMessage(error instanceof AuthRequestError ? error.message : 'Could not update this setting. Try again.');
    } finally {
      setSavingDataSaver(false);
    }
  }

  async function saveCustomStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await updateCustomStatus(customStatus.trim() || null);
  }

  async function updateCustomStatus(value: string | null) {
    if (!user || savingStatus || value === savedCustomStatus) return;
    setSavingStatus(true);
    setStatusMessage('');
    try {
      const result = await authRequest('settings', 'PATCH', { customStatus: value });
      const settings = readAccountSettings(result);
      if (!settings) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      setCustomStatus(settings.customStatus ?? '');
      setSavedCustomStatus(settings.customStatus);
      setStatusMessage(value === null ? 'Custom status cleared.' : 'Custom status updated.');
    } catch (error) {
      if (error instanceof AuthRequestError && error.status === 401) {
        setUser(null);
        setShowPresenceToFriends(null);
        setCustomStatus('');
        setSavedCustomStatus(null);
        setDataSaverMode('auto');
        setState('signed-out');
        return;
      }
      setStatusMessage(error instanceof AuthRequestError ? error.message : 'Could not update your status. Try again.');
    } finally {
      setSavingStatus(false);
    }
  }

  function editCustomStatus(value: string) {
    const sanitized = value.replace(/[\u0000-\u001f\u007f]/gu, '');
    setCustomStatus(Array.from(sanitized).slice(0, 80).join(''));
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
      <form className="account-edit-form" onSubmit={saveCustomStatus}>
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
            onChange={(event) => editCustomStatus(event.currentTarget.value)}
          />
          <span className="field-hint" id="customStatusHint">Up to 80 characters. Only friends and people in your current rooms can see it while presence visibility is on.</span>
          <span className="field-hint" id="customStatusCount" aria-live="polite">{Array.from(customStatus).length} / 80</span>
        </div>
        {statusMessage ? (
          <p className={statusMessage === 'Custom status updated.' || statusMessage === 'Custom status cleared.' ? 'form-message' : 'form-message form-message-error'} role={statusMessage === 'Custom status updated.' || statusMessage === 'Custom status cleared.' ? 'status' : 'alert'}>
            {statusMessage}
          </p>
        ) : null}
        <div className="account-setting-actions">
          <button className="button-primary" type="submit" disabled={savingStatus || customStatus.trim() === (savedCustomStatus ?? '')}>
            {savingStatus ? 'Saving…' : 'Save status'}
          </button>
          <button className="button-secondary" type="button" onClick={() => void updateCustomStatus(null)} disabled={savingStatus || savedCustomStatus === null}>
            Clear status
          </button>
        </div>
        {savingStatus ? <p className="fine-print" role="status">Saving custom status…</p> : null}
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
          <span className="field-hint">When off, friends and people in your rooms won’t see your online, last-seen, or custom status. Your account and room access are unchanged.</span>
        </div>
        {presenceMessage ? (
          <p className={presenceMessage === 'Presence visibility updated.' ? 'form-message' : 'form-message form-message-error'} role={presenceMessage === 'Presence visibility updated.' ? 'status' : 'alert'}>
            {presenceMessage}
          </p>
        ) : null}
        {savingPresence ? <p className="fine-print" role="status">Saving presence setting…</p> : null}
      </section>
      <section className="account-edit-form" aria-labelledby="data-saver-title">
        <h3 id="data-saver-title">Playback data use</h3>
        <div className="form-field">
          <label htmlFor="dataSaverMode">Default video quality</label>
          <select
            className="button-secondary"
            id="dataSaverMode"
            value={dataSaverMode}
            disabled={savingDataSaver}
            onChange={(event) => void saveDataSaverMode(event.currentTarget.value as DataSaverMode)}
          >
            <option value="auto">Automatic</option>
            <option value="high">High quality · highest rendition</option>
            <option value="balanced">Balanced · target 720p</option>
            <option value="data-saver">Data Saver · target 480p</option>
            <option value="extreme">Extreme Data Saver · target 240p</option>
          </select>
          <span className="field-hint">This account preference is applied to HLS.js streams and can be overridden per stream. High quality uses the highest rendition and may buffer on slow links. Native-HLS browsers manage quality themselves; target modes use the closest available rendition.</span>
        </div>
        {dataSaverMessage ? (
          <p className={dataSaverMessage === 'Playback quality preference updated.' ? 'form-message' : 'form-message form-message-error'} role={dataSaverMessage === 'Playback quality preference updated.' ? 'status' : 'alert'}>
            {dataSaverMessage}
          </p>
        ) : null}
        {savingDataSaver ? <p className="fine-print" role="status">Saving playback preference…</p> : null}
      </section>
      <button className="button-secondary" type="button" onClick={() => void signOut()} disabled={signingOut}>
        {signingOut ? 'Signing out…' : 'Sign out'}
      </button>
    </div>
  );
}

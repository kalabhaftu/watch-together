'use client';

import { UserCircleIcon, Video01Icon, SecurityCheckIcon, FolderVideoIcon } from '@hugeicons/core-free-icons';
import { SectionSwitcher } from '../ui/section-switcher';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  AuthRequestError,
  authRequest,
  readAccountSettings,
  readPublicUser,
  type AccountSettings,
  type PublicUser,
} from '../auth-client';
import { AccountCustomStatusSettings } from './account-custom-status-settings';
import { AccountExportPanel } from './account-export-panel';
import { AccountDeletionPanel } from './account-deletion-panel';
import { AccountSessionsPanel } from './account-sessions-panel';
import { AccountMediaQualitySettings } from './account-media-quality-settings';
import { AccountPresenceSettings } from './account-presence-settings';
import { AccountProfileEditor } from './account-profile-editor';

type AccountState = 'loading' | 'signed-in' | 'signed-out' | 'unavailable';

export function AccountPanel() {
  const router = useRouter();
  const [state, setState] = useState<AccountState>('loading');
  const [user, setUser] = useState<PublicUser | null>(null);
  const [settings, setSettings] = useState<AccountSettings | null>(null);
  const [message, setMessage] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  const loadAccount = useCallback(async () => {
    setState('loading');
    setMessage('');
    try {
      const result = await authRequest('me', 'GET');
      const currentUser = readPublicUser(result);
      if (!currentUser) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      const settingsResult = await authRequest('settings', 'GET');
      const accountSettings = readAccountSettings(settingsResult);
      if (!accountSettings) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      setUser(currentUser);
      setSettings(accountSettings);
      setState('signed-in');
    } catch (error) {
      setUser(null);
      window.dispatchEvent(new Event('watch:viewer-change'));
      setSettings(null);
      if (error instanceof AuthRequestError && error.status === 401) {
        setState('signed-out');
        return;
      }
      setState('unavailable');
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not load this account. Try again.');
    }
  }, []);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  async function signOut() {
    setSigningOut(true);
    setMessage('');
    try {
      await authRequest('logout', 'POST');
      setUser(null);
      window.dispatchEvent(new Event('watch:viewer-change'));
      setSettings(null);
      setState('signed-out');
      router.refresh();
    } catch (error) {
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not sign out. Try again.');
    } finally {
      setSigningOut(false);
    }
  }

  function handleSessionExpired() {
    setUser(null);
    window.dispatchEvent(new Event('watch:viewer-change'));
    setSettings(null);
    setState('signed-out');
  }

  function handleAccountDeleted(localDataCleared: boolean) {
    setUser(null);
    window.dispatchEvent(new Event('watch:viewer-change'));
    setSettings(null);
    setState('signed-out');
    router.replace(`/account/deleted?localCleanup=${localDataCleared ? 'complete' : 'incomplete'}`);
    router.refresh();
  }

  if (state === 'loading')
    return (
      <p className="auth-status" role="status" aria-live="polite">
        Loading your account…
      </p>
    );

  if (state === 'signed-out') {
    return (
      <div className="auth-result">
        <h2>Account settings</h2>
        <p>Sign in to manage your profile and sessions.</p>
        <Link className="button-primary auth-action-link" href="/login">
          Sign in
        </Link>
        <p className="fine-print">
          New here? <Link href="/register">Create an account</Link>.
        </p>
      </div>
    );
  }

  if (state === 'unavailable' || !user || !settings) {
    return (
      <div className="auth-result" role="status">
        <h2>Account service unavailable</h2>
        <p>{message || 'Could not load your account.'}</p>
        <button className="button-secondary" type="button" onClick={() => void loadAccount()}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="account-profile">
      <SectionSwitcher
        label="Settings"
        sections={[
          {
            label: 'Profile',
            icon: UserCircleIcon,
            content: (
              <>
                <AccountProfileEditor
                  user={user}
                  onUserChange={(updated) => {
                    setUser(updated);
                    window.dispatchEvent(new Event('watch:viewer-change'));
                  }}
                  onSessionExpired={handleSessionExpired}
                />
                <AccountCustomStatusSettings
                  initialStatus={settings.customStatus}
                  onSessionExpired={handleSessionExpired}
                />
                <AccountPresenceSettings
                  initialVisibility={settings.showPresenceToFriends}
                  onSessionExpired={handleSessionExpired}
                />
              </>
            ),
          },
          {
            label: 'Playback',
            icon: Video01Icon,
            content: (
              <AccountMediaQualitySettings
                initialMode={settings.dataSaverMode}
                onSessionExpired={handleSessionExpired}
              />
            ),
          },
          {
            label: 'Sessions',
            icon: SecurityCheckIcon,
            content: <AccountSessionsPanel onSessionExpired={handleSessionExpired} />,
          },
          {
            label: 'Data',
            icon: FolderVideoIcon,
            content: (
              <>
                <AccountExportPanel onSessionExpired={handleSessionExpired} />
                <AccountDeletionPanel
                  accountId={user.id}
                  onSessionExpired={handleSessionExpired}
                  onDeleted={handleAccountDeleted}
                />
              </>
            ),
          },
        ]}
      />
      {message ? (
        <p className="form-message form-message-error" role="alert">
          {message}
        </p>
      ) : null}
      <button className="button-secondary" type="button" onClick={() => void signOut()} disabled={signingOut}>
        {signingOut ? 'Signing out…' : 'Sign out'}
      </button>
    </div>
  );
}

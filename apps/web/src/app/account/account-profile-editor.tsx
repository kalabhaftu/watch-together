'use client';

import { useState, type FormEvent } from 'react';
import { AuthRequestError, authRequest, readPublicUser, type PublicUser } from '../auth-client';
import { ProfilePhotoSettings } from '../profile-photos/profile-photo-settings';

type AccountProfileEditorProps = {
  user: PublicUser;
  onUserChange(user: PublicUser): void;
  onSessionExpired(): void;
};

export function AccountProfileEditor({ user, onUserChange, onSessionExpired }: AccountProfileEditorProps) {
  const [username, setUsername] = useState(user.profile.username);
  const [displayName, setDisplayName] = useState(user.profile.displayName);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setMessage('');
    try {
      const result = await authRequest('profile', 'PATCH', {
        username: username.trim(),
        displayName: displayName.trim(),
      });
      const updatedUser = readPublicUser(result);
      if (!updatedUser) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      onUserChange(updatedUser);
      setUsername(updatedUser.profile.username);
      setDisplayName(updatedUser.profile.displayName);
      setMessage('Profile updated.');
    } catch (error) {
      if (error instanceof AuthRequestError && error.status === 401) {
        onSessionExpired();
        return;
      }
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not update your profile. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <ProfilePhotoSettings
        userId={user.id}
        displayName={user.profile.displayName}
        onSessionExpired={onSessionExpired}
      />
      <h2>{user.profile.displayName}</h2>
      <p className="profile-handle">@{user.profile.username}</p>
      {!user.isAnonymous && (
        <dl className="profile-details">
          <div>
            <dt>Email</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>Verification</dt>
            <dd>{user.emailVerifiedAt ? 'Verified' : 'Pending'}</dd>
          </div>
        </dl>
      )}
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
        {message ? (
          <p
            className={message === 'Profile updated.' ? 'form-message' : 'form-message form-message-error'}
            role={message === 'Profile updated.' ? 'status' : 'alert'}
          >
            {message}
          </p>
        ) : null}
        <button
          className="button-primary"
          type="submit"
          disabled={
            saving || (username.trim() === user.profile.username && displayName.trim() === user.profile.displayName)
          }
        >
          {saving ? 'Saving…' : 'Save profile'}
        </button>
      </form>
    </>
  );
}

import type { FormEventHandler } from 'react';
import type { DesktopUser } from './desktop-contracts';
import { DesktopProfilePhotoSettings } from './DesktopProfilePhotoSettings';
import { DesktopProfileAvatar } from './DesktopProfileAvatar';

type DesktopAccountProfileProps = {
  user: DesktopUser;
  initials: string;
  runtime: string;
  username: string;
  displayName: string;
  disabled: boolean;
  saving: boolean;
  onUsernameChange(value: string): void;
  onDisplayNameChange(value: string): void;
  onSave: FormEventHandler<HTMLFormElement>;
  onSessionExpired(): void;
};

export function DesktopAccountProfile({
  user,
  initials,
  runtime,
  username,
  displayName,
  disabled,
  saving,
  onUsernameChange,
  onDisplayNameChange,
  onSave,
  onSessionExpired,
}: DesktopAccountProfileProps) {
  return (
    <section className="desktop-account-profile" aria-labelledby="desktop-account-profile-title">
      <div className="profile-identity">
        <DesktopProfileAvatar viewerId={user.id} targetId={user.id} initials={initials} className="avatar avatar-large" />
        <div><h2 id="desktop-account-profile-title">{user.profile.displayName}</h2><p>@{user.profile.username}</p></div>
      </div>
      <DesktopProfilePhotoSettings
        accountId={user.id}
        initials={initials}
        onSessionExpired={onSessionExpired}
      />
      <dl className="account-details">
        <div><dt>Account type</dt><dd>{user.isGuest ? 'Guest' : 'Registered'}</dd></div>
        {!user.isGuest && <>
          <div><dt>Email</dt><dd>{user.email}</dd></div>
          <div><dt>Email status</dt><dd>{user.emailVerifiedAt ? 'Verified' : 'Not verified'}</dd></div>
        </>}
        <div><dt>Desktop runtime</dt><dd>{runtime || 'Runtime information unavailable in browser preview'}</dd></div>
        <div><dt>Session</dt><dd>Held in the app process memory; sign in again after restarting the app.</dd></div>
      </dl>
      <form className="profile-edit-form" onSubmit={onSave}>
        <h3>Edit profile</h3>
        <div className="profile-edit-fields">
          <div className="profile-edit-field">
            <label className="field-label" htmlFor="desktop-profile-name">Display name</label>
            <input
              id="desktop-profile-name"
              autoComplete="name"
              maxLength={50}
              required
              value={displayName}
              onChange={(event) => onDisplayNameChange(event.target.value)}
            />
          </div>
          <div className="profile-edit-field">
            <label className="field-label" htmlFor="desktop-profile-username">Username</label>
            <input
              id="desktop-profile-username"
              autoComplete="username"
              minLength={3}
              maxLength={24}
              pattern="[A-Za-z0-9_]{3,24}"
              required
              value={username}
              onChange={(event) => onUsernameChange(event.target.value)}
            />
            <p className="field-hint">3–24 letters, numbers, or underscores. Usernames are case-insensitive.</p>
          </div>
        </div>
        <button
          className="secondary-button"
          type="submit"
          disabled={disabled || (
            username.trim() === user.profile.username &&
            displayName.trim() === user.profile.displayName
          )}
        >
          {saving ? 'Saving…' : 'Save profile'}
        </button>
      </form>
    </section>
  );
}

import type { FormEventHandler } from 'react';

type AccountUser = {
  email: string;
  emailVerifiedAt: string | null;
  profile: { username: string; displayName: string };
};

type DesktopAccountSettingsProps = {
  user: AccountUser;
  initials: string;
  runtime: string;
  profileUsername: string;
  profileDisplayName: string;
  profileDisabled: boolean;
  profileSaving: boolean;
  onProfileUsernameChange: (value: string) => void;
  onProfileDisplayNameChange: (value: string) => void;
  onSaveProfile: FormEventHandler<HTMLFormElement>;
  customStatus: string;
  savedCustomStatus: string | null;
  customStatusMessage: string;
  onCustomStatusChange: (value: string) => void;
  onSaveCustomStatus: FormEventHandler<HTMLFormElement>;
  onClearCustomStatus: () => void;
  showPresenceToFriends: boolean | null;
  presenceSettingsLoading: boolean;
  presenceSettingsSaving: boolean;
  presenceSettingsError: string;
  onPresenceVisibilityChange: (value: boolean) => void;
  onReloadPresenceSettings: () => void;
};

export function DesktopAccountSettings({
  user,
  initials,
  runtime,
  profileUsername,
  profileDisplayName,
  profileDisabled,
  profileSaving,
  onProfileUsernameChange,
  onProfileDisplayNameChange,
  onSaveProfile,
  customStatus,
  savedCustomStatus,
  customStatusMessage,
  onCustomStatusChange,
  onSaveCustomStatus,
  onClearCustomStatus,
  showPresenceToFriends,
  presenceSettingsLoading,
  presenceSettingsSaving,
  presenceSettingsError,
  onPresenceVisibilityChange,
  onReloadPresenceSettings,
}: DesktopAccountSettingsProps) {
  return (
    <>
      <div className="profile-identity">
        <span className="avatar avatar-large" aria-hidden="true">{initials}</span>
        <div><h2>{user.profile.displayName}</h2><p>@{user.profile.username}</p></div>
      </div>
      <dl className="account-details">
        <div><dt>Email</dt><dd>{user.email}</dd></div>
        <div><dt>Email status</dt><dd>{user.emailVerifiedAt ? 'Verified' : 'Not verified'}</dd></div>
        <div><dt>Desktop runtime</dt><dd>{runtime || 'Runtime information unavailable in browser preview'}</dd></div>
        <div><dt>Session</dt><dd>Held in the app process memory; sign in again after restarting the app.</dd></div>
      </dl>
      <form className="profile-edit-form" onSubmit={onSaveProfile}>
        <h3>Edit profile</h3>
        <label className="field-label" htmlFor="desktop-profile-name">Display name</label>
        <input
          id="desktop-profile-name"
          autoComplete="name"
          maxLength={50}
          required
          value={profileDisplayName}
          onChange={(event) => onProfileDisplayNameChange(event.target.value)}
        />
        <label className="field-label" htmlFor="desktop-profile-username">Username</label>
        <input
          id="desktop-profile-username"
          autoComplete="username"
          minLength={3}
          maxLength={24}
          pattern="[A-Za-z0-9_]{3,24}"
          required
          value={profileUsername}
          onChange={(event) => onProfileUsernameChange(event.target.value)}
        />
        <p className="field-hint">3–24 letters, numbers, or underscores. Usernames are case-insensitive.</p>
        <button
          className="secondary-button"
          type="submit"
          disabled={profileDisabled || (
            profileUsername.trim() === user.profile.username &&
            profileDisplayName.trim() === user.profile.displayName
          )}
        >
          {profileSaving ? 'Saving…' : 'Save profile'}
        </button>
      </form>
      <section className="account-privacy-settings" aria-labelledby="custom-status-title">
        <div>
          <p className="eyebrow">Social</p>
          <h3 id="custom-status-title">Custom status</h3>
        </div>
        <form className="desktop-custom-status-form" onSubmit={onSaveCustomStatus}>
          <label className="field-label" htmlFor="desktop-custom-status">Status message</label>
          <input
            id="desktop-custom-status"
            autoComplete="off"
            maxLength={160}
            aria-describedby="desktop-custom-status-hint desktop-custom-status-count"
            value={customStatus}
            disabled={presenceSettingsLoading || presenceSettingsSaving || showPresenceToFriends === null}
            onChange={(event) => onCustomStatusChange(event.currentTarget.value)}
          />
          <p className="field-hint" id="desktop-custom-status-hint">Up to 80 characters. Friends and people in your current rooms can see it when presence visibility is on.</p>
          <p className="field-hint" id="desktop-custom-status-count" aria-live="polite">{Array.from(customStatus).length} / 80</p>
          {customStatusMessage ? <p className="presence-setting-status" role="status" aria-live="polite">{customStatusMessage}</p> : null}
          <div className="desktop-custom-status-actions">
            <button
              className="secondary-button"
              type="submit"
              disabled={presenceSettingsLoading || presenceSettingsSaving || showPresenceToFriends === null || customStatus.trim() === (savedCustomStatus ?? '')}
            >
              {presenceSettingsSaving ? 'Saving…' : 'Save status'}
            </button>
            <button
              className="text-button"
              type="button"
              onClick={onClearCustomStatus}
              disabled={presenceSettingsLoading || presenceSettingsSaving || savedCustomStatus === null}
            >
              Clear status
            </button>
          </div>
        </form>
      </section>
      <section className="account-privacy-settings" aria-labelledby="presence-visibility-title">
        <div>
          <p className="eyebrow">Privacy</p>
          <h3 id="presence-visibility-title">Presence visibility</h3>
        </div>
        <div className="presence-setting-row">
          <input
            className="presence-setting-checkbox"
            id="desktop-show-presence"
            type="checkbox"
            checked={showPresenceToFriends ?? false}
            disabled={presenceSettingsLoading || presenceSettingsSaving || showPresenceToFriends === null}
            onChange={(event) => onPresenceVisibilityChange(event.currentTarget.checked)}
          />
          <div className="presence-setting-copy">
            <label htmlFor="desktop-show-presence">Show when I’m online</label>
            <p>When off, friends and room members won’t see whether you’re online, when you were last seen, or your custom status. Your room access and membership stay the same.</p>
          </div>
        </div>
        {presenceSettingsLoading ? <p className="presence-setting-status" role="status">Loading account settings…</p> : null}
        {presenceSettingsSaving ? <p className="presence-setting-status" role="status">Saving account settings…</p> : null}
        {presenceSettingsError ? (
          <div className="presence-setting-error" role="alert">
            <span>{presenceSettingsError}</span>
            <button
              className="text-button"
              type="button"
              disabled={presenceSettingsLoading || presenceSettingsSaving}
              onClick={onReloadPresenceSettings}
            >
              Try again
            </button>
          </div>
        ) : null}
      </section>
    </>
  );
}

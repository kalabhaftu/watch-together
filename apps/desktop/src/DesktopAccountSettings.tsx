import type { FormEventHandler } from 'react';
import type { DesktopUser } from './desktop-contracts';
import { DesktopAccountProfile } from './DesktopAccountProfile';
import { DesktopAccountSessionsPanel } from './DesktopAccountSessionsPanel';
import { DesktopCustomStatusSettings } from './DesktopCustomStatusSettings';
import { DesktopPresencePrivacySettings } from './DesktopPresencePrivacySettings';
import { DesktopAccountDeletion } from './DesktopAccountDeletion';
import { DesktopAccountEmailChange } from './DesktopAccountEmailChange';
import { DesktopAccountExport } from './DesktopAccountExport';

type DesktopAccountSettingsProps = {
  user: DesktopUser;
  initials: string;
  runtime: string;
  profileUsername: string;
  profileDisplayName: string;
  profileDisabled: boolean;
  profileSaving: boolean;
  onProfileUsernameChange(value: string): void;
  onProfileDisplayNameChange(value: string): void;
  onSaveProfile: FormEventHandler<HTMLFormElement>;
  customStatus: string;
  savedCustomStatus: string | null;
  customStatusMessage: string;
  onCustomStatusChange(value: string): void;
  onSaveCustomStatus: FormEventHandler<HTMLFormElement>;
  onClearCustomStatus(): void;
  showPresenceToFriends: boolean | null;
  presenceSettingsLoading: boolean;
  presenceSettingsSaving: boolean;
  presenceSettingsError: string;
  onPresenceVisibilityChange(value: boolean): void;
  onReloadPresenceSettings(): void;
  onSessionExpired(): void;
  onAccountExportStarted(): void;
  onAccountDeleted(localDataCleared: boolean): void;
};

export function DesktopAccountSettings(props: DesktopAccountSettingsProps) {
  return (
    <>
      <DesktopAccountProfile
        user={props.user}
        initials={props.initials}
        runtime={props.runtime}
        username={props.profileUsername}
        displayName={props.profileDisplayName}
        disabled={props.profileDisabled}
        saving={props.profileSaving}
        onUsernameChange={props.onProfileUsernameChange}
        onDisplayNameChange={props.onProfileDisplayNameChange}
        onSave={props.onSaveProfile}
        onSessionExpired={props.onSessionExpired}
      />
      <DesktopAccountEmailChange key={props.user.id} currentEmail={props.user.email} verified={Boolean(props.user.emailVerifiedAt)} />
      <DesktopCustomStatusSettings
        value={props.customStatus}
        savedValue={props.savedCustomStatus}
        message={props.customStatusMessage}
        loading={props.presenceSettingsLoading}
        saving={props.presenceSettingsSaving}
        canEdit={props.showPresenceToFriends !== null}
        onChange={props.onCustomStatusChange}
        onSave={props.onSaveCustomStatus}
        onClear={props.onClearCustomStatus}
      />
      <DesktopPresencePrivacySettings
        showPresenceToFriends={props.showPresenceToFriends}
        loading={props.presenceSettingsLoading}
        saving={props.presenceSettingsSaving}
        error={props.presenceSettingsError}
        onVisibilityChange={props.onPresenceVisibilityChange}
        onReload={props.onReloadPresenceSettings}
      />
      <DesktopAccountSessionsPanel onSessionExpired={props.onSessionExpired} />
      <DesktopAccountExport
        onExportStarted={props.onAccountExportStarted}
        onSessionExpired={props.onSessionExpired}
      />
      <DesktopAccountDeletion accountId={props.user.id} onDeleted={props.onAccountDeleted} />
    </>
  );
}

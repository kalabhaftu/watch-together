import type { FormEventHandler } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ComputerIcon, Delete02Icon, Download01Icon, LockIcon, Mail01Icon, Message01Icon,
  Settings01Icon, UserCircleIcon, Video01Icon,
} from '@hugeicons/core-free-icons';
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

const accountSections = [
  ['desktop-account-profile-title', UserCircleIcon, 'Profile'],
  ['desktop-account-email-change-title', Mail01Icon, 'Email'],
  ['custom-status-title', Message01Icon, 'Status'],
  ['presence-visibility-title', Settings01Icon, 'Privacy'],
  ['desktop-account-sessions-title', LockIcon, 'Sessions'],
  ['desktop-account-export-title', Download01Icon, 'Data'],
  ['desktop-account-deletion-title', Delete02Icon, 'Delete account'],
  ['desktop-playback-settings-title', Video01Icon, 'Playback'],
  ['account-api-title', ComputerIcon, 'Connection'],
] as const;

export function DesktopAccountSettings(props: DesktopAccountSettingsProps) {
  return (
    <>
      <nav className="desktop-account-navigation" aria-label="Account sections">
        {accountSections.map(([id, icon, label]) => (
          <a key={id} href={`#${id}`}>
            <HugeiconsIcon icon={icon} size={17} aria-hidden /> {label}
          </a>
        ))}
      </nav>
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

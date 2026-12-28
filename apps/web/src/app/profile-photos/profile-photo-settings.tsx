'use client';
import { confirmAction } from '../ui/confirm-action';

import { useRef, type ChangeEvent } from 'react';
import { MAX_PROFILE_PHOTO_SOURCE_BYTES } from '../../../../../packages/contracts/profile-photos';
import { ProfileAvatar } from './profile-avatar';
import { useProfilePhotoSettings } from './use-profile-photo-settings';
import styles from './profile-photo-settings.module.css';

type ProfilePhotoSettingsProps = {
  userId: string;
  displayName: string;
  onSessionExpired(): void;
};

export function ProfilePhotoSettings({ userId, displayName, onSessionExpired }: ProfilePhotoSettingsProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const photo = useProfilePhotoSettings(userId, onSessionExpired);
  const initials = Array.from(displayName.trim())[0]?.toUpperCase() ?? 'W';

  function onFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) void photo.choose(file);
  }

  function confirmRemoval() {
    void confirmAction('Remove your profile photo?', 'Remove photo').then(confirmed => { if (confirmed) void photo.remove(); });
  }

  return (
    <section className={styles.panel} aria-labelledby="profile-photo-heading">
      <div className={styles.previewRow}>
        <ProfileAvatar
          userId={userId}
          initials={initials}
          previewSrc={photo.selection?.previewUrl}
          className={styles.avatar}
        />
        <div>
          <h3 id="profile-photo-heading">Profile photo</h3>
          <p>Choose a JPEG, PNG, or WebP image. It is centered and cropped to a square before upload.</p>
          <p>Visible to signed-in accounts unless either account has blocked the other.</p>
        </div>
      </div>
      <input
        ref={inputRef}
        className={styles.fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        onChange={onFileSelected}
        aria-label="Choose a profile photo"
      />
      <div className={styles.actions}>
        <button className="button-secondary" type="button" onClick={() => inputRef.current?.click()} disabled={photo.busy || photo.preparing}>
          {photo.preparing ? 'Preparing preview…' : photo.selection ? 'Choose another photo' : 'Choose photo'}
        </button>
        {photo.selection ? (
          <>
            <button className="button-primary" type="button" onClick={() => void photo.save()} disabled={photo.busy || photo.preparing}>
              {photo.busy ? 'Saving…' : 'Save photo'}
            </button>
            <button className="button-secondary" type="button" onClick={photo.discard} disabled={photo.busy || photo.preparing}>
              Discard preview
            </button>
          </>
        ) : null}
        <button className="button-secondary" type="button" onClick={confirmRemoval} disabled={photo.busy || photo.preparing}>
          {photo.busy && !photo.selection ? 'Removing…' : 'Remove photo'}
        </button>
      </div>
      <p className={styles.hint}>The selected source can be up to {MAX_PROFILE_PHOTO_SOURCE_BYTES / 1024 / 1024} MiB. The saved PNG is limited to 512 × 512 pixels and 512 KiB.</p>
      {photo.message ? <p className={styles.message} role="status">{photo.message}</p> : null}
    </section>
  );
}

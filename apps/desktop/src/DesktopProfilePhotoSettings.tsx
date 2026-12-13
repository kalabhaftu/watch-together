import { useRef, type ChangeEvent } from 'react';
import { MAX_PROFILE_PHOTO_BYTES, MAX_PROFILE_PHOTO_SOURCE_BYTES } from '../../../packages/contracts/profile-photos';
import { useDesktopProfilePhoto } from './useDesktopProfilePhoto';
import './styles/profile-photo-settings.css';

type DesktopProfilePhotoSettingsProps = {
  accountId: string;
  initials: string;
  onSessionExpired(): void;
};

export function DesktopProfilePhotoSettings({ accountId, initials, onSessionExpired }: DesktopProfilePhotoSettingsProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const photo = useDesktopProfilePhoto({ accountId, onSessionExpired });

  function onFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) void photo.choose(file);
  }

  function confirmRemoval() {
    if (window.confirm('Remove your profile photo?')) void photo.remove();
  }

  return (
    <section className="desktop-profile-photo-settings" aria-labelledby="desktop-profile-photo-heading">
      <div className="desktop-profile-photo-preview-row">
        {photo.previewUrl ? (
          <img
            className="desktop-profile-photo-avatar"
            src={photo.previewUrl}
            alt={photo.hasSelection ? 'Selected profile photo preview' : 'Profile photo'}
          />
        ) : (
          <span className="avatar avatar-large desktop-profile-photo-avatar" aria-hidden="true">{initials}</span>
        )}
        <div className="desktop-profile-photo-copy">
          <h3 id="desktop-profile-photo-heading">Profile photo</h3>
          <p>Choose a JPEG, PNG, or WebP image. It is centered and cropped to a square before upload.</p>
          <p>Visible to signed-in accounts unless either account has blocked the other.</p>
        </div>
      </div>
      <input
        ref={inputRef}
        className="desktop-profile-photo-file-input"
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        onChange={onFileSelected}
        aria-label="Choose a profile photo"
      />
      <div className="desktop-profile-photo-actions">
        <button
          className="secondary-button"
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={photo.loading || photo.busy || photo.preparing}
        >
          {photo.preparing ? 'Preparing preview…' : photo.hasSelection ? 'Choose another' : 'Choose photo'}
        </button>
        {photo.hasSelection ? (
          <>
            <button className="secondary-button" type="button" onClick={() => void photo.save()} disabled={photo.busy || photo.preparing}>
              {photo.busy ? 'Saving…' : 'Save photo'}
            </button>
            <button className="text-button" type="button" onClick={photo.discard} disabled={photo.busy || photo.preparing}>
              Discard preview
            </button>
          </>
        ) : null}
        <button
          className="text-button"
          type="button"
          onClick={confirmRemoval}
          disabled={photo.loading || photo.busy || photo.preparing || (!photo.hasPhoto && !photo.hasSelection)}
        >
          {photo.busy && !photo.hasSelection ? 'Removing…' : 'Remove photo'}
        </button>
      </div>
      <p className="desktop-profile-photo-hint">
        {photo.loading
          ? 'Loading your saved photo…'
          : `Choose a source up to ${MAX_PROFILE_PHOTO_SOURCE_BYTES / 1024 / 1024} MiB. The saved PNG is limited to ${MAX_PROFILE_PHOTO_BYTES / 1024} KiB and 512 × 512 pixels.`}
      </p>
      {photo.message ? <p className="desktop-profile-photo-message" role="status">{photo.message}</p> : null}
    </section>
  );
}

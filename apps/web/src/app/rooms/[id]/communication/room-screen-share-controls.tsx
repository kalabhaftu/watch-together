'use client';

import { HugeiconsIcon } from '@hugeicons/react';
import { ScreenShareIcon, ScreenShareOffIcon } from '@hugeicons/core-free-icons';
import { useEffect, useState } from 'react';
import type { Room } from 'livekit-client';
import type { DataSaverMode } from '../../../auth-client';
import styles from './room-screen-share-controls.module.css';
import { RoomVideoTrack } from './room-video-track';
import { RoomScreenShareQualityControls } from './room-screen-share-quality-controls';
import {
  roomScreenShareQualityModeForAccount,
  roomScreenShareQualityProfile,
  type RoomScreenShareQualityMode,
} from './room-screen-share-quality-policy';
import { useRoomScreenShare } from './use-room-screen-share';
import { useBrowserNetworkEstimate } from '../../../media-playback/use-browser-network-estimate';

export function useRoomScreenShareControls({
  room,
  accountQualityMode,
  accountQualityReady,
}: {
  room: Room;
  accountQualityMode: DataSaverMode;
  accountQualityReady: boolean;
}) {
  const screenShare = useRoomScreenShare(room);
  const accountDefaultMode = roomScreenShareQualityModeForAccount(accountQualityMode);
  const [includeAudio, setIncludeAudio] = useState(false);
  const [qualityMode, setQualityMode] = useState<RoomScreenShareQualityMode>(accountDefaultMode);
  const [qualityModeOverridden, setQualityModeOverridden] = useState(false);
  const estimate = useBrowserNetworkEstimate();
  const selectedProfile = roomScreenShareQualityProfile(qualityMode, estimate);
  const displayProfile = screenShare.captureProfile ?? selectedProfile;

  useEffect(() => {
    setIncludeAudio(false);
    setQualityModeOverridden(false);
  }, [room]);

  useEffect(() => {
    if (!qualityModeOverridden) setQualityMode(accountDefaultMode);
  }, [accountDefaultMode, qualityModeOverridden]);

  return {
    screenShare,
    accountQualityReady,
    includeAudio,
    setIncludeAudio,
    selectedProfile,
    displayProfile,
    qualityModeOverridden,
    setQualityModeOverridden,
    setQualityMode,
  };
}
type ScreenControls = ReturnType<typeof useRoomScreenShareControls>;

export function ScreenButton({ controls, reconnecting }: { controls: ScreenControls; reconnecting: boolean }) {
  const { screenShare, accountQualityReady, includeAudio, selectedProfile } = controls;
  const sharing = screenShare.phase === 'sharing';
  const previewing = screenShare.phase === 'previewing' || screenShare.phase === 'publishing';
  const label = sharing
    ? 'Stop sharing'
    : previewing
      ? 'Cancel preview'
      : screenShare.phase === 'requesting'
        ? 'Choosing…'
        : 'Choose screen';
  return (
    <button
      type="button"
      data-active={sharing}
      title={screenShare.phase === 'off' ? 'Choose a screen for a private preview' : label}
      aria-label={label}
      aria-pressed={sharing}
      disabled={
        screenShare.phase === 'requesting' || (screenShare.phase === 'off' && (!accountQualityReady || reconnecting))
      }
      onClick={() => {
        if (sharing) screenShare.stopSharing();
        else if (previewing) screenShare.cancelPreview();
        else void screenShare.startPreview(includeAudio, selectedProfile);
      }}
    >
      <HugeiconsIcon icon={sharing ? ScreenShareOffIcon : ScreenShareIcon} size={20} aria-hidden />
      {label}
    </button>
  );
}
export function ScreenSettings({ controls }: { controls: ScreenControls }) {
  const {
    screenShare,
    accountQualityReady,
    includeAudio,
    setIncludeAudio,
    displayProfile,
    qualityModeOverridden,
    setQualityModeOverridden,
    setQualityMode,
  } = controls;
  return (
    <div className={styles.section}>
      <RoomScreenShareQualityControls
        mode={displayProfile.mode}
        profile={displayProfile}
        settings={screenShare.previewTrack?.mediaStreamTrack.getSettings() ?? null}
        usingAccountDefault={!qualityModeOverridden}
        disabled={!accountQualityReady || screenShare.phase !== 'off'}
        accountQualityReady={accountQualityReady}
        onModeChange={(mode) => {
          setQualityModeOverridden(true);
          setQualityMode(mode);
        }}
      />

      {screenShare.phase === 'off' ? (
        <>
          <label className={styles.description}>
            <input
              type="checkbox"
              checked={includeAudio}
              onChange={(event) => setIncludeAudio(event.currentTarget.checked)}
            />{' '}
            Include available screen or tab audio
          </label>
          <p className={styles.description}>Choose a tab or screen with audio support.</p>
        </>
      ) : null}
    </div>
  );
}
export function ScreenFeeds({ controls, reconnecting }: { controls: ScreenControls; reconnecting: boolean }) {
  const { screenShare } = controls;
  return (
    <>
      {screenShare.phase === 'requesting' ? (
        <div className={styles.status} role="status" aria-live="polite">
          <span className={styles.statusTitle}>Waiting for screen selection</span>
          <span>Choose a screen to preview privately.</span>
        </div>
      ) : null}

      {screenShare.phase === 'previewing' || screenShare.phase === 'publishing' ? (
        <>
          <div className={styles.status} role="status" aria-live="polite">
            <span className={styles.statusTitle}>
              {screenShare.phase === 'publishing' ? 'Starting screen share' : 'Private preview only'}
            </span>
            <span>
              {screenShare.phase === 'publishing'
                ? 'Connecting to the room. Your screen may appear to members as soon as it connects.'
                : 'Only you can see or hear the preview until you share.'}
            </span>
            {screenShare.phase === 'previewing' ? (
              <span>
                {screenShare.hasScreenAudio
                  ? 'Screen audio included.'
                  : screenShare.audioRequested
                    ? 'The browser did not provide audio for this selection. Video can still be shared.'
                    : 'Screen audio is off for this preview.'}
              </span>
            ) : null}
          </div>

          {screenShare.previewTrack ? (
            <div className={styles.tiles} aria-label="Private screen preview">
              <figure className={styles.tile}>
                <RoomVideoTrack track={screenShare.previewTrack} label="Private screen preview" muted fit="contain" />
                <figcaption className={styles.caption}>
                  {screenShare.phase === 'publishing' ? 'Screen share is starting' : 'Only you can see this preview'}
                </figcaption>
              </figure>
            </div>
          ) : null}

          <div className={styles.actions}>
            <button
              className="button-primary"
              type="button"
              onClick={() => void screenShare.publishPreview()}
              disabled={reconnecting || screenShare.phase !== 'previewing' || !screenShare.previewTrack}
              aria-busy={screenShare.phase === 'publishing'}
            >
              {screenShare.phase === 'publishing' ? 'Starting share…' : 'Share screen'}
            </button>
            <button className="button-secondary" type="button" onClick={screenShare.cancelPreview}>
              Cancel preview
            </button>
          </div>
        </>
      ) : null}

      {screenShare.phase === 'sharing' ? (
        <>
          <div className={`${styles.status} ${styles.statusSharing}`} role="status" aria-live="polite">
            <span className={styles.statusDot} aria-hidden="true" />
            <span className={styles.statusTitle}>Sharing with room members</span>
            <span>
              {screenShare.hasScreenAudio
                ? 'Screen audio is on.'
                : screenShare.audioRequested
                  ? 'Your screen is shared. The browser did not provide a shareable audio track.'
                  : 'Screen audio is off.'}
            </span>
          </div>
          {screenShare.previewTrack ? (
            <div className={styles.tiles} aria-label="Your shared screen">
              <figure className={styles.tile}>
                <RoomVideoTrack track={screenShare.previewTrack} label="Your shared screen" muted fit="contain" />
                <figcaption className={styles.caption}>You are sharing this screen</figcaption>
              </figure>
            </div>
          ) : null}
        </>
      ) : null}

      {screenShare.error ? (
        <p className={styles.error} role="alert">
          {screenShare.error}
        </p>
      ) : null}

      {screenShare.remoteScreenTracks.length > 0 ? (
        <div className={styles.tiles} aria-label="Room member screen shares">
          {screenShare.remoteScreenTracks.map((entry) => (
            <figure className={styles.tile} key={entry.key}>
              <RoomVideoTrack
                track={entry.track}
                label={`Screen shared by ${entry.participantName}`}
                muted
                fit="contain"
              />
              <figcaption className={styles.caption}>{entry.participantName} is sharing a screen</figcaption>
            </figure>
          ))}
        </div>
      ) : null}
    </>
  );
}

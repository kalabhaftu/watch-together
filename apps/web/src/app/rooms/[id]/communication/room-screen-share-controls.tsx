'use client';

import type { Room } from 'livekit-client';
import styles from './room-screen-share-controls.module.css';
import { RoomVideoTrack } from './room-video-track';
import { useRoomScreenShare } from './use-room-screen-share';

export function RoomScreenShareControls({ room }: { room: Room }) {
  const screenShare = useRoomScreenShare(room);

  return (
    <section className={styles.section} aria-label="Room screen sharing">
      <div className={styles.heading}>
        <div>
          <h4 className={styles.title}>Screen sharing</h4>
          <p className={styles.description}>
            Choose a screen to preview it privately, then share it with everyone in the room.
          </p>
        </div>
        {screenShare.phase === 'off' ? (
          <button
            className="button-secondary"
            type="button"
            onClick={() => void screenShare.startPreview()}
          >
            Choose screen
          </button>
        ) : null}
      </div>

      {screenShare.phase === 'off' ? (
        <div className={styles.status} role="status">
          <span className={styles.statusTitle}>Not sharing</span>
          <span>Screen capture starts only when you choose a screen.</span>
        </div>
      ) : null}

      {screenShare.phase === 'requesting' ? (
        <div className={styles.status} role="status" aria-live="polite">
          <span className={styles.statusTitle}>Waiting for screen selection</span>
          <span>The browser screen picker is open. Your screen has not been shared. Cancel in the picker to return.</span>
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
                : 'Nobody else in the room can see this preview until you choose Share screen.'}
            </span>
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
              disabled={screenShare.phase !== 'previewing' || !screenShare.previewTrack}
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
            <span>Your screen is visible to people in this room.</span>
            <button className="button-secondary" type="button" onClick={screenShare.stopSharing}>
              Stop sharing
            </button>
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

      {screenShare.error ? <p className={styles.error} role="alert">{screenShare.error}</p> : null}

      {screenShare.remoteScreenTracks.length > 0 ? (
        <div className={styles.tiles} aria-label="Room member screen shares">
          {screenShare.remoteScreenTracks.map((entry) => (
            <figure className={styles.tile} key={entry.key}>
              <RoomVideoTrack track={entry.track} label={`Screen shared by ${entry.participantName}`} muted fit="contain" />
              <figcaption className={styles.caption}>{entry.participantName} is sharing a screen</figcaption>
            </figure>
          ))}
        </div>
      ) : null}
    </section>
  );
}

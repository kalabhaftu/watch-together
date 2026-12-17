'use client';

import type { RoomPlaybackStreamPhase } from './use-room-playback-stream';
import styles from './playback-stream.module.css';

export function PlaybackStreamControls({
  isLocalFile,
  streamAvailable,
  isOwner,
  canPublish,
  captureSupported,
  phase,
  hasHostVideo,
  usingHostPlayback,
  outgoingMaxBitrate,
  outgoingMaxFrameRate,
  error,
  onStart,
  onConnect,
  onStop,
  onUseHostPlayback,
  onUseLocalPlayback,
}: {
  isLocalFile: boolean;
  streamAvailable: boolean;
  isOwner: boolean;
  canPublish: boolean;
  captureSupported: boolean;
  phase: RoomPlaybackStreamPhase;
  hasHostVideo: boolean;
  usingHostPlayback: boolean;
  outgoingMaxBitrate: number;
  outgoingMaxFrameRate: number;
  error: string;
  onStart(): void;
  onConnect(): void;
  onStop(): void;
  onUseHostPlayback(): void;
  onUseLocalPlayback(): void;
}) {
  if (!isLocalFile) return null;

  const connecting = phase === 'connecting' || phase === 'publishing';
  const status = connecting
    ? phase === 'publishing' ? 'Publishing the selected local video…' : 'Connecting to the playback stream…'
    : phase === 'streaming'
      ? 'Your selected local video is streaming to this room.'
      : phase === 'connected'
        ? hasHostVideo ? 'The host playback stream is connected.' : 'Connected to the host. Waiting for the host to start streaming.'
        : isOwner
          ? canPublish
            ? 'Your matching local video is ready to stream to the room.'
            : 'Load the matching local file before starting a host stream.'
          : streamAvailable
            ? 'You can watch with a matching local file or connect to the active host stream.'
            : 'No host stream is active. You can still watch with a matching local file.';

  return (
    <section className={styles.panel} aria-label="Local video room stream">
      <p className={styles.status} role="status">{status}</p>
      <div className={styles.actions}>
        {isOwner ? (
          phase === 'streaming' || phase === 'publishing' ? (
            <button className="button-secondary" type="button" onClick={onStop}>{phase === 'publishing' ? 'Cancel host stream' : 'Stop host stream'}</button>
          ) : phase === 'connecting' ? (
            <button className="button-secondary" type="button" onClick={onStop}>Cancel host stream</button>
          ) : (
            <button className="button-secondary" type="button" onClick={onStart} disabled={!canPublish || !captureSupported || connecting}>
              {connecting ? 'Starting host stream…' : 'Stream this video to the room'}
            </button>
          )
        ) : phase === 'connected' ? (
          <>
            {usingHostPlayback ? (
              <button className="button-secondary" type="button" onClick={onUseLocalPlayback}>Use a matching local file</button>
            ) : (
              <button className="button-secondary" type="button" onClick={onUseHostPlayback}>Use host playback</button>
            )}
            <button className="text-button" type="button" onClick={onStop}>Disconnect from host</button>
          </>
        ) : phase === 'connecting' ? (
          <button className="button-secondary" type="button" onClick={onStop}>Cancel connection</button>
        ) : streamAvailable ? (
          <button className="button-secondary" type="button" onClick={onConnect} disabled={connecting}>
            {connecting ? 'Connecting…' : phase === 'error' ? 'Reconnect to host stream' : 'Connect to host stream'}
          </button>
        ) : null}
      </div>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {isOwner && !captureSupported ? (
        <p className={styles.note}>This browser cannot capture a local video element. Keep using synchronized matching files on each device.</p>
      ) : null}
      <p className={styles.note}>
        Host streaming sends the current video and available audio to room members. Captions and subtitles stay local. No file upload or automatic format conversion occurs.
      </p>
      <p className={styles.note}>
        Host video requests up to {outgoingMaxFrameRate} fps with an encoding cap near {Math.round(outgoingMaxBitrate / 1000)} Kbps. The source resolution may remain higher than the Data Saver target; actual network use varies, and this cap is not a bandwidth guarantee.
      </p>
    </section>
  );
}

'use client';
import { ThemeSelect } from '../../ui/theme-select';


import type { RoomPlaybackStreamPhase } from './use-room-playback-stream';
import {
  roomScreenShareQualityModes,
  type RoomScreenShareQualityMode,
  type RoomScreenShareQualityProfile,
} from './communication/room-screen-share-quality-policy';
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
  streamQualityMode,
  streamProfile,
  remoteMaxHeight,
  remoteQuality,
  onStreamQualityModeChange,
  onRemoteQualityChange,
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
  streamQualityMode: RoomScreenShareQualityMode;
  streamProfile: RoomScreenShareQualityProfile;
  remoteMaxHeight: number | null;
  remoteQuality: 'auto' | 180 | 360 | 540 | 720 | 1080;
  onStreamQualityModeChange(mode: RoomScreenShareQualityMode): void;
  onRemoteQualityChange(height: 'auto' | 180 | 360 | 540 | 720 | 1080): void;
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
          <>
            <label className={styles.qualityControl}>
              Stream quality
              <ThemeSelect
                value={streamQualityMode}
                disabled={phase === 'streaming' || phase === 'publishing' || connecting}
                onChange={(event) => onStreamQualityModeChange(event.currentTarget.value as RoomScreenShareQualityMode)}
              >
                {roomScreenShareQualityModes().map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.value === 'automatic' ? `${option.label} · ${streamProfile.maxHeight}p` : option.label}
                  </option>
                ))}
              </ThemeSelect>
            </label>
            {phase === 'streaming' || phase === 'publishing' ? (
              <button className="button-secondary" type="button" onClick={onStop}>
                {phase === 'publishing' ? 'Cancel host stream' : 'Stop host stream'}
              </button>
            ) : phase === 'connecting' ? (
              <button className="button-secondary" type="button" onClick={onStop}>Cancel host stream</button>
            ) : (
              <button className="button-secondary" type="button" onClick={onStart} disabled={!canPublish || !captureSupported || connecting}>
                {connecting ? 'Starting host stream…' : 'Stream this video to the room'}
              </button>
            )}
          </>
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
      {!isOwner && phase === 'connected' && hasHostVideo && remoteMaxHeight !== null ? (
        <label className={styles.qualityControl}>
          Stream quality
          <ThemeSelect
            value={remoteQuality === 'auto' ? 'auto' : String(remoteQuality)}
            onChange={(event) => {
              const value = event.currentTarget.value;
              onRemoteQualityChange(value === 'auto' ? 'auto' : Number(value) as 180 | 360 | 540 | 720 | 1080);
            }}
          >
            <option value="auto">Auto · up to {remoteMaxHeight}p</option>
            {(remoteMaxHeight >= 1080 ? [360, 720, 1080] : remoteMaxHeight >= 720 ? [180, 360, 720] : [180, 360])
              .filter((height) => height <= remoteMaxHeight)
              .map((height) => <option key={height} value={height}>{height}p</option>)}
          </ThemeSelect>
        </label>
      ) : null}
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {isOwner && !captureSupported ? (
        <p className={styles.note}>This browser cannot capture a local video element. Keep using synchronized matching files on each device.</p>
      ) : null}
      <p className={styles.note}>
        Host streaming sends the current video and available audio to room members. Captions and subtitles stay local. No file upload or automatic format conversion occurs.
      </p>
      <p className={styles.note}>
        {isOwner
          ? `Host stream is capped at ${streamProfile.maxHeight}p, ${streamProfile.maxFrameRate} fps, and ${Math.round(streamProfile.maxBitrate / 1000)} Kbps. Viewers can choose a published quality up to this cap.`
          : remoteMaxHeight !== null
            ? `The host stream tops out at ${remoteMaxHeight}p. Choose a lower published quality if it helps playback.`
            : 'Connect to the host stream to see its available quality levels.'}
      </p>
    </section>
  );
}

import { useEffect } from 'react';
import type { Room } from 'livekit-client';
import type { DataSaverMode } from '../../../packages/contracts/account-settings';
import { DesktopRoomCameraQualityControl } from './DesktopRoomCameraQualityControl';
import { DesktopRoomVideo } from './DesktopRoomVideo';
import { useDesktopRoomCamera } from './useDesktopRoomCamera';
import { useDesktopRoomCameraQuality } from './useDesktopRoomCameraQuality';
import { DesktopRoomCameraDeviceControl } from './DesktopRoomCameraDeviceControl';
import { DesktopRoomCameraAutoDisableControl } from './DesktopRoomCameraAutoDisableControl';
import { useDesktopRoomCameraDevices } from './useDesktopRoomCameraDevices';
import { useDesktopRoomRemoteVideos } from './useDesktopRoomRemoteVideos';
import { useDesktopRoomScreenShare } from './useDesktopRoomScreenShare';
import { DesktopRoomScreenShareQualityControl } from './DesktopRoomScreenShareQualityControl';
import { useDesktopRoomScreenShareQuality } from './useDesktopRoomScreenShareQuality';
import { ComputerScreenShareIcon, Video01Icon, VideoOffIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';

type DesktopRoomMediaPanelProps = {
  room: Room | null;
  enabled: boolean;
  canStartCapture: boolean;
  accountQualityMode: DataSaverMode;
  accountQualityLoading: boolean;
};

export function DesktopRoomMediaPanel({ room, enabled, canStartCapture, accountQualityMode, accountQualityLoading }: DesktopRoomMediaPanelProps) {
  const camera = useDesktopRoomCamera(room, enabled);
  const quality = useDesktopRoomCameraQuality(accountQualityMode, Boolean(camera.track));
  const cameraDevices = useDesktopRoomCameraDevices(room, enabled);
  const screen = useDesktopRoomScreenShare(room, enabled);
  const screenQuality = useDesktopRoomScreenShareQuality(accountQualityMode, quality.estimate);
  const remoteVideos = useDesktopRoomRemoteVideos(room, enabled);

  useEffect(() => {
    if (camera.track) void cameraDevices.refreshDevices();
  }, [camera.track, cameraDevices.refreshDevices]);

  return (
    <section
      className="desktop-room-media"
      aria-label="Room camera and screen sharing"
      aria-busy={camera.starting || screen.selecting || screen.publishing}
    >
      {camera.track || screen.previewTrack || screen.videoTrack || remoteVideos.length > 0 ? (
        <div className="desktop-room-video-grid" role="group" aria-label="Room video and screen shares">
          {camera.track ? <DesktopRoomVideo track={camera.track} label="Your camera" local /> : null}
          {screen.previewTrack ? <DesktopRoomVideo track={screen.previewTrack} label="Private screen preview" kind="screen" local /> : null}
          {screen.videoTrack ? <DesktopRoomVideo track={screen.videoTrack} label="Your shared screen" kind="screen" local /> : null}
          {remoteVideos.map((entry) => (
            <DesktopRoomVideo
              key={entry.key}
              track={entry.track}
              kind={entry.source}
              label={`${entry.participantName} · ${entry.source === 'screen' ? 'shared screen' : 'camera'}`}
            />
          ))}
        </div>
      ) : null}

      <div className="desktop-room-media-actions">
        {camera.track ? (
          <button className="secondary-button" type="button" onClick={() => void camera.stopCamera()}>
            <HugeiconsIcon icon={VideoOffIcon} size={18} aria-hidden /> Stop camera
          </button>
        ) : camera.starting ? (
          <button className="secondary-button" type="button" onClick={() => void camera.stopCamera()}>Cancel camera request</button>
        ) : (
          <button
            className="secondary-button"
            type="button"
            onClick={() => void camera.startCamera(cameraDevices.selectedDeviceId, quality.profile)}
            disabled={!canStartCapture || accountQualityLoading || camera.starting}
          >
            <HugeiconsIcon icon={Video01Icon} size={18} aria-hidden /> {camera.starting ? 'Starting camera…' : 'Start camera'}
          </button>
        )}

        {screen.videoTrack ? (
          <button className="quiet-danger-button" type="button" onClick={screen.stopSharing}>Stop sharing</button>
        ) : screen.previewTrack ? (
          <>
            <button
              className="primary-button"
              type="button"
              onClick={() => void screen.startSharing()}
              disabled={!canStartCapture || screen.publishing}
            >
              {screen.publishing ? 'Starting share…' : 'Share this screen'}
            </button>
            <button className="secondary-button" type="button" onClick={screen.cancelPreview}>Cancel preview</button>
          </>
        ) : (
          <button
            className="secondary-button"
            type="button"
            onClick={() => void screen.selectScreen(screenQuality.profile)}
            disabled={!canStartCapture || screen.selecting}
          >
            <HugeiconsIcon icon={ComputerScreenShareIcon} size={18} aria-hidden /> {screen.selecting ? 'Opening screen picker…' : 'Share screen'}
          </button>
        )}
      </div>

      <details className="desktop-room-capture-settings">
        <summary>Capture settings</summary>
        <DesktopRoomCameraDeviceControl
          devices={cameraDevices.devices}
          selectedDeviceId={cameraDevices.selectedDeviceId}
          error={cameraDevices.error}
          disabled={!canStartCapture || camera.starting || Boolean(camera.track)}
          onSelect={cameraDevices.selectDevice}
        />
        <DesktopRoomCameraQualityControl
          mode={quality.mode}
          profile={quality.profile}
          activeProfile={camera.activeProfile}
          track={camera.track}
          usingAccountDefault={quality.usingAccountDefault}
          disabled={accountQualityLoading || camera.starting || quality.disabled}
          onSelect={quality.changeMode}
        />
        <DesktopRoomCameraAutoDisableControl
          room={room}
          enabled={enabled}
          cameraEnabled={Boolean(camera.track)}
          cameraStarting={camera.starting}
          estimate={quality.estimate}
          turnCameraOff={camera.stopCamera}
        />
        <DesktopRoomScreenShareQualityControl
          mode={screenQuality.mode}
          profile={screenQuality.profile}
          captureProfile={screen.captureProfile}
          track={screen.previewTrack ?? screen.videoTrack}
          usingAccountDefault={screenQuality.usingAccountDefault}
          disabled={accountQualityLoading || screen.selecting || screen.publishing || Boolean(screen.previewTrack) || Boolean(screen.videoTrack)}
          onSelect={screenQuality.changeMode}
        />

        {!screen.videoTrack && !screen.previewTrack ? (
          <label className="desktop-room-share-audio-option">
            <input
              type="checkbox"
              checked={screen.includeAudio}
              onChange={(event) => screen.setIncludeAudio(event.currentTarget.checked)}
              disabled={!canStartCapture || screen.selecting}
            />
            <span>Include screen audio when supported</span>
          </label>
        ) : null}
        <p className="field-hint">Screen audio depends on Windows and WebView support. Sharing starts only after you preview and confirm the selected screen.</p>
      </details>

      <p className="desktop-room-media-active" role="status" aria-live="polite">
        {camera.track && screen.videoTrack
          ? 'Your camera and screen are being shared with this room.'
          : camera.track
            ? 'Your camera is on in this room.'
            : screen.videoTrack
              ? 'Your screen is being shared with this room.'
              : ''}
      </p>

      {camera.error ? <p className="desktop-room-voice-error" role="alert">{camera.error}</p> : null}
      {screen.error ? <p className="desktop-room-voice-error" role="alert">{screen.error}</p> : null}

    </section>
  );
}

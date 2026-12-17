import { DesktopPlaybackStreamMedia } from './DesktopPlaybackStreamMedia';
import type { useDesktopPlaybackStream } from './useDesktopPlaybackStream';

type PlaybackStreamState = ReturnType<typeof useDesktopPlaybackStream>;

function phaseLabel(phase: PlaybackStreamState['phase']): string {
  if (phase === 'connecting') return 'Connecting to the host stream…';
  if (phase === 'publishing') return 'Starting the host stream…';
  if (phase === 'streaming') return 'Your local video is streaming to this room.';
  if (phase === 'connected') return 'Connected to the host stream.';
  if (phase === 'reconnecting') return 'Reconnecting to the host stream…';
  if (phase === 'error') return 'The host stream could not connect.';
  return 'No host stream connection on this device.';
}

export function DesktopPlaybackStreamControls({
  isOwner,
  streamAvailable,
  localSourceLoaded,
  stream,
  onUseLocalCopy,
}: {
  isOwner: boolean;
  streamAvailable: boolean;
  localSourceLoaded: boolean;
  stream: PlaybackStreamState;
  onUseLocalCopy?: () => void;
}) {
  const connecting = stream.phase === 'connecting' || stream.phase === 'publishing';
  const ownerPublishing = stream.phase === 'streaming' || stream.phase === 'publishing' || stream.phase === 'reconnecting';
  const guestConnected = stream.phase === 'connected' || stream.phase === 'reconnecting';
  const guestStatus = stream.phase === 'connected' && !stream.videoTrack
    ? 'Connected to the host. Waiting for the video track…'
    : phaseLabel(stream.phase);
  const status = isOwner
    ? stream.phase === 'off' && stream.canPublish
      ? 'Your matching local video is ready to stream to the room.'
      : !localSourceLoaded
        ? 'Load the matching local video before starting a host stream.'
        : phaseLabel(stream.phase)
    : streamAvailable
      ? guestStatus
      : 'No host stream is active. You can keep watching with a matching local copy.';

  return (
    <section className="desktop-playback-stream" aria-label="Host playback stream" aria-busy={connecting}>
      <p className="desktop-playback-stream-status" role="status" aria-live="polite">{status}</p>
      <div className="desktop-playback-stream-actions">
        {isOwner ? (
          ownerPublishing ? (
            <button className="quiet-danger-button" type="button" onClick={() => void stream.stop()}>Stop host stream</button>
          ) : stream.phase === 'connecting' ? (
            <button className="secondary-button" type="button" onClick={() => void stream.stop()}>Cancel host stream</button>
          ) : (
            <button
              className="secondary-button"
              type="button"
              onClick={() => void stream.startHostStream()}
              disabled={!stream.canPublish || !stream.canCapture || connecting}
            >
              {connecting ? 'Starting host stream…' : 'Stream this video to the room'}
            </button>
          )
        ) : streamAvailable ? (
          guestConnected ? (
            <button className="secondary-button" type="button" onClick={() => void stream.stop()}>Stop watching host stream</button>
          ) : stream.phase === 'connecting' ? (
            <button className="secondary-button" type="button" onClick={() => void stream.stop()}>Cancel connection</button>
          ) : (
            <button className="secondary-button" type="button" onClick={() => void stream.joinHostStream()} disabled={connecting}>
              {connecting ? 'Connecting…' : 'Watch host stream'}
            </button>
          )
        ) : null}
        {!isOwner && streamAvailable && localSourceLoaded && onUseLocalCopy ? (
          <button className="secondary-button" type="button" onClick={onUseLocalCopy}>Use matching local video</button>
        ) : null}
        {!isOwner && guestConnected && stream.audioBlocked ? (
          <button className="secondary-button" type="button" onClick={() => void stream.enableAudio()}>Enable host audio</button>
        ) : null}
      </div>
      {stream.error ? <p className="desktop-playback-stream-error" role="alert">{stream.error}</p> : null}
      {!isOwner && guestConnected ? (
        <DesktopPlaybackStreamMedia
          videoTracks={stream.videoTrack ? [stream.videoTrack] : []}
          audioTracks={stream.audioTrack ? [stream.audioTrack] : []}
        />
      ) : null}
      {isOwner && !stream.canCapture ? <p className="desktop-playback-stream-note">This app cannot capture the local video here. Matching local files remain available.</p> : null}
      {isOwner && stream.canCapture ? <p className="desktop-playback-stream-note">Streaming uses your outgoing connection. No file is uploaded or converted.</p> : null}
    </section>
  );
}

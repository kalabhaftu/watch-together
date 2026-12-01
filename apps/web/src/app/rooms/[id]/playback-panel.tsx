'use client';

import Link from 'next/link';
import { PlaybackPlayerView } from './playback-player-view';
import { PlaybackQueuePanel } from './playback-queue-panel';
import { useDevicePlayback } from './use-device-playback';
import { useWatchHistoryRecording } from './use-watch-history-recording';
import { useRoomPlaybackController } from './use-room-playback-controller';

export function PlaybackPanel({ roomId, role }: { roomId: string; role: string }) {
  const room = useRoomPlaybackController({ roomId, role });
  const device = useDevicePlayback({
    playback: room.playback,
    getPlaybackSnapshot: room.getPlaybackSnapshot,
    getServerOffsetMs: room.getServerOffsetMs,
  });
  useWatchHistoryRecording({
    videoRef: device.videoRef,
    sourceUrl: room.playback?.sourceUrl ?? null,
    title: room.playback?.title ?? null,
    isLoaded: device.localSourceLoaded && device.localSourceUrl === room.playback?.sourceUrl,
  });

  async function loadSelected() {
    const selected = room.getSelectedItem();
    if (!selected) {
      room.setMessage('Choose a queue item to load.');
      return;
    }
    device.allowSource(selected.sourceUrl);
    const loaded = await room.runCommand({ command: 'load', sourceUrl: selected.sourceUrl, title: selected.title });
    if (loaded) {
      device.markSourceLoaded(selected.sourceUrl);
    } else {
      device.revokeSourcePermission();
    }
  }

  async function seekTo(value: number) {
    device.setCurrentPosition(value);
    await room.runCommand({ command: 'seek', positionMs: Math.round(value * 1_000) });
  }

  const connectionLabel = room.connection === 'connected'
    ? 'Live sync connected'
    : room.connection === 'reconnecting'
      ? 'Reconnecting sync'
      : room.connection === 'paused'
        ? 'Sync paused while hidden'
        : room.connection === 'fallback'
          ? 'Periodic sync only'
          : 'Connecting sync';

  if (room.loadState === 'loading') {
    return <section className="playback-panel"><p className="auth-status" role="status" aria-live="polite">Connecting to room playback…</p></section>;
  }
  if (room.loadState === 'signed-out') {
    return (
      <section className="playback-panel" aria-labelledby="playback-title">
        <div className="playback-section-heading"><h3 id="playback-title">Synchronized playback</h3></div>
        <p className="form-message" role="alert">Sign in to view room playback.</p>
        <Link className="button-primary auth-action-link" href={`/login?next=${encodeURIComponent(`/rooms/${roomId}`)}`}>Sign in</Link>
      </section>
    );
  }
  if (room.loadState === 'no-access') {
    return (
      <section className="playback-panel" aria-labelledby="playback-title">
        <div className="playback-section-heading"><h3 id="playback-title">Synchronized playback</h3></div>
        <p className="form-message" role="status">Your access to this room has ended.</p>
        <Link className="button-secondary auth-action-link" href="/rooms">Back to rooms</Link>
      </section>
    );
  }
  if (room.loadState === 'unavailable' || !room.queue) {
    return (
      <section className="playback-panel" aria-labelledby="playback-title">
        <div className="playback-section-heading"><h3 id="playback-title">Synchronized playback</h3><span className="sync-state">Unavailable</span></div>
        <p className="form-message" role="status">{room.message || 'Playback service is unavailable.'}</p>
        <button className="button-secondary" type="button" onClick={room.retry}>Try again</button>
      </section>
    );
  }

  return (
    <section className="playback-panel" aria-labelledby="playback-title">
      <div className="playback-section-heading">
        <div>
          <p className="status-kicker">Direct browser media · no server relay</p>
          <h3 id="playback-title">Synchronized playback</h3>
        </div>
        <span className={`sync-state sync-${room.connection}`} role="status" aria-live="polite">
          <span className="badge-dot" aria-hidden="true" />{connectionLabel}
        </span>
      </div>

      <PlaybackPlayerView
        roomId={roomId}
        playback={room.playback}
        isOwner={room.isOwner}
        busy={room.busy}
        localSourceLoaded={device.localSourceLoaded && device.localSourceUrl === room.playback?.sourceUrl}
        localMessage={device.localMessage}
        videoRef={device.videoRef}
        currentTime={device.currentTime}
        duration={device.duration}
        rateInput={room.rateInput}
        onLoadedMetadata={device.onLoadedMetadata}
        onTimeUpdate={device.onTimeUpdate}
        onVideoError={device.onVideoError}
        onLoadOnThisDevice={device.loadOnThisDevice}
        onPlayOnThisDevice={() => void device.startLocalPlayback()}
        onUnloadOnThisDevice={device.unloadOnThisDevice}
        onTogglePlayback={() => void room.runCommand({ command: room.playback?.isPlaying ? 'pause' : 'play' })}
        onSeekChange={device.setCurrentPosition}
        onSeekCommit={(time) => void seekTo(time)}
        onSeekKeyUp={(time, key) => {
          if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) void seekTo(time);
        }}
        onRateChange={(value) => {
          const playbackRate = Number(value);
          room.setRateInput(value);
          void room.runCommand({ command: 'rate', playbackRate });
        }}
        onLoopChange={(loop) => void room.runCommand({ command: 'loop', loop })}
      />

      <PlaybackQueuePanel
        roomId={roomId}
        isOwner={room.isOwner}
        busy={room.busy}
        queue={room.queue}
        currentQueueItemId={room.playback?.currentQueueItemId ?? null}
        selectedItemId={room.selectedItemId}
        sourceUrlInput={room.sourceUrlInput}
        titleInput={room.titleInput}
        onSourceUrlChange={room.setSourceUrlInput}
        onTitleChange={room.setTitleInput}
        onAddQueueItem={(event) => void room.addQueueItem(event)}
        onLoadSelected={() => void loadSelected()}
        onNextItem={() => void room.nextItem()}
        onSelectItem={room.setSelectedItemId}
        onChangeQueueItem={(itemId, action, direction) => void room.changeQueueItem(itemId, action, direction)}
      />

      {room.message ? <p className="form-message" role="status" aria-live="polite">{room.message}</p> : null}
    </section>
  );
}
